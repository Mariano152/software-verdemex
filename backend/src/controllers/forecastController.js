import { forecastModel } from '../models/forecastModel.js';
import { odooService } from '../services/odooService.js';
import { isSuperuser } from '../config/permissions.js';

const integer = (value) => Number.parseInt(value, 10);
const validPeriod = (year, month) => year >= 2020 && year <= 2100 && month >= 1 && month <= 12;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const mexicoDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
const mondayOf = (dateString) => {
  const date = new Date(`${dateString}T12:00:00Z`);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  return date.toISOString().slice(0, 10);
};
const monthBounds = (year, month) => ({
  from: `${year}-${String(month).padStart(2, '0')}-01`,
  to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
});
const sellerScope = (req, requested) => req.authUser.role === 'vendedor' ? req.authUser.id : (integer(requested) || null);
const asAmount = (value) => Number(value);
const validateAssignedCustomer = async (sellerUserId, partnerId) => {
  const [catalog, sellers] = await Promise.all([odooService.getForecastCatalog(), forecastModel.listSellers()]);
  const seller = sellers.find((row) => Number(row.id) === Number(sellerUserId));
  const customer = catalog.customers.find((row) => Number(row.id) === Number(partnerId));
  return Boolean(seller?.odoo_user_id && customer && Number(customer.salespersonId) === Number(seller.odoo_user_id));
};

export const forecastController = {
  async catalog(req, res, next) {
    try {
      const [catalog, sellers] = await Promise.all([odooService.getForecastCatalog(), forecastModel.listSellers()]);
      const accountByOdooId = new Map(sellers.map((seller) => [seller.odoo_user_id, seller]));
      res.json({
        customers: req.authUser.role === 'vendedor'
          ? catalog.customers.filter((customer) => customer.salespersonId === req.authUser.odoo_user_id)
          : catalog.customers,
        odooSellers: catalog.sellers.map((seller) => {
          const account = accountByOdooId.get(seller.id);
          return {
            ...seller,
            hasAccount: Boolean(account),
            accountUserId: account?.id || null,
            accountName: account ? `${account.first_name || ''} ${account.last_name || ''}`.trim() : null
          };
        }),
        sellers: req.authUser.role === 'vendedor' ? sellers.filter((row) => row.id === req.authUser.id) : sellers
      });
    } catch (error) { next(error); }
  },

  async dashboard(req, res, next) {
    try {
      const now = mexicoDate();
      const year = integer(req.query.year) || integer(now.slice(0, 4));
      const month = integer(req.query.month) || integer(now.slice(5, 7));
      if (!validPeriod(year, month)) return res.status(400).json({ error: 'Periodo inválido' });
      const sellerUserId = sellerScope(req, req.query.sellerUserId);
      const period = await forecastModel.getOrCreatePeriod(year, month);
      const { from, to } = monthBounds(year, month);
      const [forecasts, commitments, invoices, sellers] = await Promise.all([
        forecastModel.listForecasts(period.id, sellerUserId),
        forecastModel.listWhatIf(from, to, sellerUserId),
        odooService.getCustomerInvoices({ from, to, includeLines: false }),
        forecastModel.listSellers()
      ]);
      const allowedOdooIds = new Set(sellers.filter((s) => !sellerUserId || s.id === sellerUserId).map((s) => s.odoo_user_id).filter(Boolean));
      const actualRows = invoices.orders.filter((row) => !sellerUserId || allowedOdooIds.has(row.salesperson?.id));
      const actualByPartner = {};
      const actualBySellerPartner = {};
      const localSellerByOdoo = new Map(sellers.map((seller) => [seller.odoo_user_id, seller.id]));
      actualRows.forEach((row) => {
        if (!row.customer?.id) return;
        actualByPartner[row.customer.id] = (actualByPartner[row.customer.id] || 0) + row.untaxed;
        const localSellerId = localSellerByOdoo.get(row.salesperson?.id);
        if (localSellerId) {
          const key = `${localSellerId}:${row.customer.id}`;
          actualBySellerPartner[key] = (actualBySellerPartner[key] || 0) + row.untaxed;
        }
      });
      const forecastTotal = forecasts.reduce((sum, row) => sum + Number(row.amount), 0);
      const actualTotal = actualRows.reduce((sum, row) => sum + row.untaxed, 0);
      const currentWeek = mondayOf(now);
      const currentWhatIf = commitments.filter((row) => String(row.week_start).slice(0,10) === currentWeek);
      res.json({ period, currentWeek, forecasts, commitments, actualByPartner, actualBySellerPartner, sellers, metrics: {
        forecast: forecastTotal, actual: actualTotal,
        whatIf: currentWhatIf.reduce((sum, row) => sum + Number(row.amount), 0),
        variance: actualTotal - forecastTotal
      }});
    } catch (error) { next(error); }
  },

  async saveForecast(req, res, next) {
    try {
      const year=integer(req.body.year), month=integer(req.body.month);
      if (!validPeriod(year, month)) return res.status(400).json({ error:'Periodo inválido' });
      const amount=asAmount(req.body.amount), partnerId=integer(req.body.partnerId);
      if (!partnerId || !Number.isFinite(amount) || amount < 0 || !String(req.body.customerName||'').trim()) return res.status(400).json({ error:'Cliente y cantidad válida son requeridos' });
      const period=await forecastModel.getOrCreatePeriod(year, month);
      if (period.is_locked) return res.status(409).json({ error:'El forecast de este mes está cerrado. Un administrador debe abrirlo.' });
      const sellerUserId=sellerScope(req, req.body.sellerUserId);
      if (!sellerUserId) return res.status(400).json({ error:'Selecciona un vendedor' });
      if (!await validateAssignedCustomer(sellerUserId, partnerId)) return res.status(403).json({ error:'Este cliente no está asignado al vendedor seleccionado en Odoo' });
      const entry=await forecastModel.upsertForecast({ periodId:period.id,sellerUserId,partnerId,customerName:String(req.body.customerName).trim(),amount,updatedBy:req.user.id });
      res.json({ entry });
    } catch(error){ next(error); }
  },

  async saveWhatIf(req,res,next){
    try{
      const amount=asAmount(req.body.amount), partnerId=integer(req.body.partnerId), weekStart=String(req.body.weekStart||'');
      if(!partnerId || !Number.isFinite(amount) || amount<0 || !isoDate.test(weekStart) || mondayOf(weekStart)!==weekStart) return res.status(400).json({error:'Cliente, semana y cantidad válida son requeridos'});
      const currentWeek=mondayOf(mexicoDate());
      if(req.authUser.role==='vendedor' && weekStart!==currentWeek) return res.status(409).json({error:'Esta semana ya terminó y no puede ser modificada'});
      const sellerUserId=sellerScope(req,req.body.sellerUserId);
      if(!sellerUserId) return res.status(400).json({error:'Selecciona un vendedor'});
      if (!await validateAssignedCustomer(sellerUserId, partnerId)) return res.status(403).json({ error:'Este cliente no está asignado al vendedor seleccionado en Odoo' });
      const entry=await forecastModel.upsertWhatIf({sellerUserId,partnerId,customerName:String(req.body.customerName||'').trim(),weekStart,amount,updatedBy:req.user.id});
      res.json({entry});
    }catch(error){next(error);}
  },

  async setLock(req,res,next){
    try{
      if(req.authUser.role!=='admin' || (!isSuperuser(req.authUser) && !req.authUser.permissions?.includes('forecast.manage'))) return res.status(403).json({error:'No tienes permiso para abrir o cerrar el forecast'});
      const year=integer(req.body.year),month=integer(req.body.month);
      if(!validPeriod(year,month) || typeof req.body.locked!=='boolean') return res.status(400).json({error:'Periodo y estado requeridos'});
      const period=await forecastModel.setPeriodLock(year,month,req.body.locked,req.user.id);
      res.json({period,title:`Forecast ${year}-${String(month).padStart(2,'0')} ${req.body.locked?'cerrado':'abierto'}`});
    }catch(error){next(error);}
  }
};


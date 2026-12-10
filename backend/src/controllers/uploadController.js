import cloudinaryPkg from 'cloudinary';
import {
  ALLOWED_UPLOAD_FORMATS,
  generatePublicId,
  getAllowedFolderPrefixes,
  validateUploadFolder
} from '../utils/cloudinarySigner.js';

const DEFAULT_FOLDER = process.env.CLOUDINARY_DOCUMENTS_FOLDER || 'verdemex/documentos';

export const uploadController = {
  async getCloudinarySignature(req, res) {
    try {
      const requestedFolder = typeof req.query.folder === 'string' && req.query.folder.trim()
        ? req.query.folder
        : DEFAULT_FOLDER;
      const folder = validateUploadFolder(requestedFolder, getAllowedFolderPrefixes());
      if (!folder) {
        return res.status(400).json({ message: 'La carpeta de destino no está permitida.' });
      }

      const filename = typeof req.query.filename === 'string' ? req.query.filename : 'documento';
      // El public_id siempre se genera en el servidor; se ignora el que envíe el cliente.
      const publicId = generatePublicId(filename);
      const timestamp = Math.floor(Date.now() / 1000);
      const overwrite = false;

      // Todo lo que va en paramsToSign debe enviarse EXACTAMENTE igual a Cloudinary.
      const paramsToSign = {
        allowed_formats: ALLOWED_UPLOAD_FORMATS,
        folder,
        overwrite,
        public_id: publicId,
        timestamp
      };

      const signature = cloudinaryPkg.utils.api_sign_request(
        paramsToSign,
        process.env.CLOUDINARY_API_SECRET
      );

      /*
       * Contrato para el cliente: agregar cada par de `uploadParams` al FormData
       * (más `file`) y enviarlo con POST a
       * https://api.cloudinary.com/v1_1/{cloudName}/{uploadPath}/upload.
       * No se debe cambiar ni omitir ningún valor: la firma dejaría de ser válida.
       */
      const uploadParams = {
        ...paramsToSign,
        overwrite: String(overwrite),
        signature,
        api_key: process.env.CLOUDINARY_API_KEY
      };

      res.json({
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        apiKey: process.env.CLOUDINARY_API_KEY,
        folder,
        publicId,
        overwrite,
        allowedFormats: ALLOWED_UPLOAD_FORMATS,
        timestamp,
        signature,
        uploadPath: 'raw',
        uploadParams
      });
    } catch (error) {
      console.error('Error generando firma de Cloudinary:', error);
      res.status(500).json({
        message: 'No se pudo preparar la carga del archivo. Inténtalo de nuevo.'
      });
    }
  }
};

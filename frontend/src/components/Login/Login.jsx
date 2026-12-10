import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LuEye, LuEyeOff, LuLeaf, LuLock, LuSprout } from 'react-icons/lu';
import { useAuth } from '../../hooks/useAuth';
import './Login.css';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login, error, clearError } = useAuth();

  const handleLogin = async (event) => {
    event.preventDefault();
    clearError();
    setLoading(true);

    try {
      const authUser = await login(identifier, password);
      if (authUser) {
        const nextPath = authUser.role === 'conductor'
          ? '/profile'
          : authUser.role === 'vendedor'
            ? '/forecast'
            : '/dashboard';
        navigate(nextPath);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-decorative" aria-hidden="true">
        <LuLeaf className="login-leaf login-leaf-1" />
        <LuSprout className="login-leaf login-leaf-2" />
        <LuLeaf className="login-leaf login-leaf-3" />
      </div>

      <main className="login-card">
        <div className="login-header">
          <div className="login-logo" aria-hidden="true">
            <LuLeaf />
          </div>
          <p className="login-brand">
            Verdemex <span className="login-brand-tag">Fleet OS</span>
          </p>
          <h1>Sistema de Gestión de Flotilla</h1>
          <p className="login-subtitle">Control operativo ecológico</p>
        </div>

        {error && <div id="login-error" className="alert alert-danger" role="alert">{error}</div>}

        <form onSubmit={handleLogin} className="login-form">
          <div className="form-group">
            <label htmlFor="identifier">Usuario o correo</label>
            <input
              id="identifier"
              type="text"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="usuario o correo"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Contraseña</label>
            <div className="login-password">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Tu contraseña"
                autoComplete="current-password"
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
              />
              <button
                type="button"
                className="login-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label="Mostrar contraseña"
                aria-pressed={showPassword}
                aria-controls="password"
              >
                {showPassword ? <LuEyeOff aria-hidden="true" /> : <LuEye aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg login-btn"
            disabled={loading}
            aria-busy={loading}
          >
            {loading ? (
              <>
                <span className="loading" aria-hidden="true"></span>
                <span>Iniciando sesión…</span>
              </>
            ) : 'Iniciar sesión'}
          </button>
        </form>

        <p className="login-footer">
          <LuLock aria-hidden="true" />
          <span>Acceso exclusivo para personal autorizado de Verdemex</span>
        </p>
      </main>
    </div>
  );
}

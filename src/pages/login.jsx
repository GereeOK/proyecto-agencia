import { useState, useEffect } from "react";
import { Simbolo } from "../components/Logo";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/navbar";
import Footer from "../components/footer";
import SelectorIdioma from "../components/SelectorIdioma";
import { useAuth } from "../context/authContext";
import { useTranslation } from "react-i18next";
import { resetPassword } from "../firebase/auth";

const Login = () => {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState(null);
  const [loading, setLoading]   = useState(false);
  const [pendingRedirect, setPendingRedirect] = useState(false);
  const [verPassword, setVerPassword] = useState(false);
  const [aviso, setAviso] = useState(null);
  const { t } = useTranslation();

  const navigate = useNavigate();
  const { login, loginWithGoogle, user, cuentaDesactivada } = useAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) { setError(t("login.errCampos")); return; }
    setLoading(true);
    setError(null);
    try {
      setPendingRedirect(true);
      await login(email, password);
    } catch (err) {
      setPendingRedirect(false);
      setLoading(false);
      switch (err.code) {
        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
          setError(t("login.errUsuario")); break;
        case "auth/too-many-requests":
          setError(t("login.errIntentos")); break;
        default:
          setError(t("login.errGeneral"));
      }
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      setPendingRedirect(true);
      await loginWithGoogle();
    } catch {
      setPendingRedirect(false);
      setLoading(false);
      setError(t("login.errGoogle"));
    }
  };

  useEffect(() => {
    if (pendingRedirect && user) {
      navigate(user.role === "admin" ? "/admin" : "/servicios");
    }
  }, [pendingRedirect, user, navigate]);

  useEffect(() => {
    if (pendingRedirect && cuentaDesactivada) {
      setPendingRedirect(false);
      setLoading(false);
      setError(t("login.errDesactivada"));
    }
  }, [pendingRedirect, cuentaDesactivada, t]);

  const handleOlvide = async () => {
    setError(null);
    setAviso(null);
    if (!email.trim()) { setAviso(t("login.resetPideEmail")); return; }
    try {
      await resetPassword(email.trim());
      setAviso(t("login.resetEnviado"));
    } catch (err) {
      // Por seguridad no se distingue si el email existe o no
      if (err.code === "auth/user-not-found") setAviso(t("login.resetEnviado"));
      else setError(t("login.errReset"));
    }
  };

  const inputCls =
    "w-full border-2 border-gray-200 focus:border-primary-400 rounded-xl px-3 py-2.5 text-sm outline-none transition-colors bg-white";

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />

      <main className="flex-grow flex items-center justify-center px-4 py-12">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden">

          {/* Card header */}
          <div className="bg-primary-600 px-8 py-7 text-center text-white">
            <Simbolo className="w-12 h-12 mx-auto mb-2 text-white" />
            <h1 className="text-2xl font-bold">{t("login.bienvenida")}</h1>
            <p className="text-primary-50 text-sm mt-1">{t("login.subtitulo")}</p>
            <div className="mt-4"><SelectorIdioma oscuro /></div>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="px-8 py-7 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-gray-600 mb-1">{t("login.email")}</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@ejemplo.com"
                className={inputCls}
                required
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-gray-600 mb-1">{t("login.password")}</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={verPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputCls} pr-20`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setVerPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-primary-600 hover:text-primary-700 px-2 py-1"
                  aria-pressed={verPassword}
                >
                  {verPassword ? t("login.ocultar") : t("login.mostrar")}
                </button>
              </div>
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={handleOlvide}
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  {t("login.olvidaste")}
                </button>
              </div>
            </div>

            {aviso && (
              <div className="bg-celeste-50 border border-celeste-100 text-celeste-700 text-sm rounded-xl px-3 py-2" role="status">
                {aviso}
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm disabled:opacity-50 transition-colors"
            >
              {loading ? t("login.entrando") : t("login.titulo")}
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-xs text-gray-500">{t("login.o")}</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-sm font-semibold text-gray-700 disabled:opacity-50 transition-colors"
            >
              <img
                src="/google.svg"
                alt="Google"
                className="w-4 h-4"
              />
              {t("login.continuarGoogle")}
            </button>

            <p className="text-center text-sm text-gray-500">
              {t("login.sinCuentaCorto")}{" "}
              <Link to="/register" className="text-primary-600 hover:text-primary-700 font-semibold">
                {t("login.registrate")}
              </Link>
            </p>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Login;

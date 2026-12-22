import { useState } from "react";
import {
  getAuth,
  createUserWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import {
  getFirestore,
  setDoc,
  doc,
} from "firebase/firestore";
import { app } from "../firebase/config";
import i18n from "../i18n";
import { tr } from "../utils/tr";

const auth = getAuth(app);
const db = getFirestore(app);

// MEJORA (RF-02 – Registro + RNF-03 – Seguridad): Se agregan validaciones
// del lado del cliente antes de llamar a Firebase, para cumplir con
// RNF-03: "Validación de formularios en cliente y servidor."
// También se mejoran los mensajes de error según el código Firebase.

export const useRegister = () => {
  const [fullname, setFullname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  // MEJORA: Validación en cliente antes de llamar a Firebase
  const validar = ({ isSeller, agencia }) => {
    if (!fullname.trim()) return tr("app.elNombreCompletoEsObligatorio");
    if (!email.trim()) return tr("app.elEmailEsObligatorio");
    if (!/\S+@\S+\.\S+/.test(email)) return tr("app.elEmailNoTieneUnFormato");
    if (password.length < 6)
      return tr("app.laContrasenaDebeTenerAlMenos");
    if (isSeller && !agencia?.trim())
      return tr("app.elNombreDeLaAgenciaEs");
    return null;
  };

  const register = async ({ isSeller, agencia, logoAgencia }) => {
    setError(null);
    setSuccess(null);

    const errorValidacion = validar({ isSeller, agencia });
    if (errorValidacion) {
      setError(errorValidacion);
      return;
    }

    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      await updateProfile(user, { displayName: fullname });

      // La agencia queda pendiente de aprobación ("sellerAprobado: false") y
      // su empresa vive en companies/{uid}: las reglas solo le dejan crear esa.
      await setDoc(doc(db, "users", user.uid), {
        email: user.email,
        fullname,
        role: isSeller ? "seller" : "user",
        companyId: isSeller ? user.uid : null,
        ...(isSeller && { sellerAprobado: false }),
        // MEJORA: Se registra el campo "activo" desde el inicio para consistencia
        // con la función desactivarUsuario() que lo usa en Usuarios.jsx.
        activo: true,
        idioma: i18n.language?.startsWith("en") ? "en" : "es",
      });

      if (isSeller) {
        await setDoc(doc(db, "companies", user.uid), {
          name: agencia,
          logo: logoAgencia || "",
        });
        // authContext leyó el perfil antes de este setDoc (con rol "user"):
        // recargar para que tome el rol seller y muestre el panel.
        window.location.reload();
        return;
      }

      setSuccess(tr("app.usuarioRegistradoExitosamenteYaPodesIniciar"));
      setFullname("");
      setEmail("");
      setPassword("");
    } catch (err) {
      // MEJORA: Mensajes de error específicos según el código de Firebase
      // en lugar de un mensaje genérico para todos los errores.
      switch (err.code) {
        case "auth/email-already-in-use":
          setError(tr("app.yaExisteUnaCuentaConEse"));
          break;
        case "auth/invalid-email":
          setError(tr("app.elEmailIngresadoNoEsValido"));
          break;
        case "auth/weak-password":
          setError(tr("app.laContrasenaEsDemasiadoDebilUsa"));
          break;
        default:
          setError(tr("app.noSePudoRegistrarIntentaMas"));
      }
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return {
    fullname,
    setFullname,
    email,
    setEmail,
    password,
    setPassword,
    error,
    success,
    loading,
    register,
  };
};

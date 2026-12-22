import React, { createContext, useContext, useEffect, useState } from "react";
import {
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { app } from "../firebase/config";
import i18n from "../i18n";

const auth = getAuth(app);
const provider = new GoogleAuthProvider();
const db = getFirestore(app);

// Idioma elegido antes de iniciar sesión: al entrar pasa al perfil
const IDIOMA_ELEGIDO = "baires_idioma_elegido";

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cuentaDesactivada, setCuentaDesactivada] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const userDocRef = doc(db, "users", currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);

          let userData = {
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || "",
            role: "user", // default
            companyId: null,
            logo: null,
          };

          if (userDocSnap.exists()) {
            const firestoreData = userDocSnap.data();

            // Cuenta desactivada por el admin: se cierra la sesión y el login avisa
            if (firestoreData.activo === false) {
              setCuentaDesactivada(true);
              await signOut(auth);
              return;
            }

            userData = {
              ...userData,
              displayName: firestoreData.fullname || currentUser.displayName || "",
              role: firestoreData.role || "user",
              companyId: firestoreData.companyId || null,
              logo: firestoreData.logo || null,
              idioma: firestoreData.idioma || null,
              // Sin el campo cuenta como aprobado (sellers anteriores a la revisión)
              sellerAprobado: firestoreData.sellerAprobado !== false,
            };
          }

          // RF-02: si eligió idioma en la pantalla de ingreso, ese queda en el
          // perfil; si no, el del perfil manda sobre el del navegador
          const elegido = sessionStorage.getItem(IDIOMA_ELEGIDO);
          if (elegido && userDocSnap.exists()) {
            sessionStorage.removeItem(IDIOMA_ELEGIDO);
            userData.idioma = elegido;
            updateDoc(userDocRef, { idioma: elegido })
              .catch((err) => console.error("No se pudo guardar el idioma:", err));
          }
          if (userData.idioma) i18n.changeLanguage(userData.idioma);

          setUser(userData);
        } catch (error) {
          console.error("Error al obtener datos del usuario:", error);
          setUser({
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || "",
            role: "user",
            companyId: null,
            logo: null,
          });
        }
      } else {
        setUser(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = (email, password) => {
    setCuentaDesactivada(false);
    return signInWithEmailAndPassword(auth, email, password);
  };

  const loginWithGoogle = () => {
    setCuentaDesactivada(false);
    return signInWithPopup(auth, provider);
  };

  const logout = () => {
    return signOut(auth);
  };

  // RF-02: edición básica del perfil (nombre e idioma preferido). Solo
  // escribe los campos que vienen.
  const actualizarPerfil = async ({ fullname, idioma }) => {
    const cambios = {
      ...(fullname !== undefined && { fullname }),
      ...(idioma !== undefined && { idioma }),
    };
    await setDoc(doc(db, "users", user.uid), cambios, { merge: true });
    if (idioma) i18n.changeLanguage(idioma);
    setUser((prev) => ({
      ...prev,
      ...(fullname !== undefined && { displayName: fullname }),
      ...(idioma !== undefined && { idioma }),
    }));
  };

  const cambiarIdioma = (idioma) => {
    i18n.changeLanguage(idioma);
    if (user) actualizarPerfil({ idioma }).catch((err) => console.error("No se pudo guardar el idioma:", err));
    else sessionStorage.setItem(IDIOMA_ELEGIDO, idioma);
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithGoogle, logout, actualizarPerfil, cambiarIdioma, loading, cuentaDesactivada }}>
      {children}
    </AuthContext.Provider>
  );
};

import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Home from "../pages/Home";
import Login from "../pages/login";
import Register from "../pages/register";
import MisReservas from "../pages/mis-reservas";
import Favoritos from "../pages/Favoritos";
import ProtectedRoute from "./ProtectedRoute";
import PublicRoute from "./PublicRoute";
import ReservaExitosa from "../pages/reserva-exitosa";
import Servicios from "../pages/Servicios";
import Paquetes from "../pages/Paquetes";
import PaqueteDetalle from "../pages/PaqueteDetalle";
import PantallaPago from "../pages/PantallaPago";
import PagoExitoso from "../pages/PagoExitoso";
import PagoFallido from "../pages/PagoFallido";
import Cargando from "../components/Cargando";

// El perfil (por los gráficos) y los paneles se descargan recién al entrar
const Perfil = lazy(() => import("../pages/perfil"));
const AdminLayout = lazy(() => import("../admin/AdminLayout"));
const Dashboard = lazy(() => import("../admin/Dashboard"));
const ServiciosAdmin = lazy(() => import("../admin/Servicios"));
const Usuarios = lazy(() => import("../admin/Usuarios"));
const Empresas = lazy(() => import("../admin/Empresas"));
const PaquetesAdmin = lazy(() => import("../admin/Paquetes"));
const ReservasAdmin = lazy(() => import("../admin/Reservas"));
const Consultas = lazy(() => import("../admin/Consultas"));
const Quejas = lazy(() => import("../admin/Quejas"));
const ResenasAdmin = lazy(() => import("../admin/Resenas"));
const HomeSeller = lazy(() => import("../seller/HomeSeller"));

const AppRoutes = () => {
  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        {/* Públicas */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />

        {/* /reservas redirige a /servicios */}
        <Route path="/reservas" element={<Navigate to="/servicios" replace />} />
        <Route path="/servicios" element={<Servicios />} />
        <Route path="/paquetes" element={<Paquetes />} />
        <Route path="/paquetes/:id" element={<PaqueteDetalle />} />

        {/* Protegidas */}
        <Route path="/mis-reservas" element={<ProtectedRoute><MisReservas /></ProtectedRoute>} />
        <Route path="/favoritos" element={<ProtectedRoute><Favoritos /></ProtectedRoute>} />
        <Route path="/perfil" element={<ProtectedRoute><Perfil /></ProtectedRoute>} />
        <Route path="/reserva-exitosa" element={<ProtectedRoute><ReservaExitosa /></ProtectedRoute>} />

        {/* Pago — protegido, recibe reserva por location.state */}
        <Route path="/pagar" element={<ProtectedRoute><PantallaPago /></ProtectedRoute>} />

        {/* Retorno de plataformas de pago — sin protección para que MP/PayPal puedan redirigir */}
        <Route path="/pago-exitoso" element={<PagoExitoso />} />
        <Route path="/pago-fallido" element={<PagoFallido />} />

        {/* Seller */}
        <Route path="/seller" element={<ProtectedRoute requiredRole="seller"><HomeSeller /></ProtectedRoute>} />

        {/* Admin */}
        <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminLayout /></ProtectedRoute>}>
          <Route index element={<Dashboard />} />
          <Route path="servicios" element={<ServiciosAdmin />} />
          <Route path="usuarios" element={<Usuarios />} />
          <Route path="empresas" element={<Empresas />} />
          <Route path="paquetes" element={<PaquetesAdmin />} />
          <Route path="reservas" element={<ReservasAdmin />} />
          <Route path="consultas" element={<Consultas />} />
          <Route path="quejas" element={<Quejas />} />
          <Route path="resenas" element={<ResenasAdmin />} />
        </Route>

        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;

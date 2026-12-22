import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext";
import Cargando from "../components/Cargando";

const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) return <Cargando />;

  if (user) {
    return <Navigate to="/reservas" replace />;
  }

  return children;
};

export default PublicRoute;
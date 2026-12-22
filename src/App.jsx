import { Toaster } from 'sonner';
import AppRoutes from './routes/AppRoutes';
import Confirmacion from './components/Confirmacion';

const App = () => (
  <>
    <AppRoutes />
    <Confirmacion />
    <Toaster position="bottom-right" richColors closeButton duration={3500} />
  </>
);

export default App;

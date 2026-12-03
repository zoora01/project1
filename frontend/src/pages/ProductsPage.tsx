import { useAuth } from '../contexts/AuthContext';
import ProductManagementView from '../components/products/ProductManagementView';
import CatalogPage from './CatalogPage';

export default function ProductsPage() {
  const { user } = useAuth();

  // ADMIN manages full product catalog, prices, and stock
  if (user?.role === 'ADMIN') {
    return <ProductManagementView />;
  }

  // USER / RESTAURANT views read-only commodity catalog
  return <CatalogPage />;
}

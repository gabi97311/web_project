import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { A11yProvider } from './A11yContext';
import { AuthProvider } from './AuthContext';
import { ToastProvider } from './components/ToastContext';
import { I18nProvider } from './i18n';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <A11yProvider>
          <ToastProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </ToastProvider>
        </A11yProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>
);

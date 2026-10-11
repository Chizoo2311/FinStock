import React from 'react'
import ReactDOM from 'react-dom/client'
import { ToastContainer } from 'react-toastify'
import App from './App.jsx'
import QueryProvider from './components/QueryProvider.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/inter/wght-italic.css'
import 'react-toastify/dist/ReactToastify.css'
import './index.css'
import './responsive-utilities.css'
import './App.css'
import './shared-pagination.css'
import './summary-metric-cards.css'
import './mobile-header.css'
import './insight-modal-layout.css'
import './view-actions.css'
import './dialog-layout.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/pos-sw.js').catch(() => {
    window.dispatchEvent(new CustomEvent('finstock:offline-shell-error'));
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <QueryProvider><App /></QueryProvider>
    </AppErrorBoundary>
    <ToastContainer newestOnTop closeButton pauseOnFocusLoss={false} />
  </React.StrictMode>,
)

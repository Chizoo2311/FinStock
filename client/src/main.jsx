import React from 'react'
import ReactDOM from 'react-dom/client'
import { ToastContainer } from 'react-toastify'
import App from './App.jsx'
import QueryProvider from './components/QueryProvider.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/inter/wght-italic.css'
import 'react-toastify/dist/ReactToastify.css'
import './styles/global/index.css'
import './styles/global/responsive-utilities.css'
import './styles/global/shared-pagination.css'
import './styles/global/summary-metric-cards.css'
import './styles/global/mobile-header.css'
import './styles/global/insight-modal-layout.css'
import './styles/global/view-actions.css'
import './styles/global/dialog-layout.css'
// Last on purpose: one look for every filter dropdown across modules.
import './styles/global/filter-dropdowns.css'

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

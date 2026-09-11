import React from 'react'
import ReactDOM from 'react-dom/client'
import { ToastContainer } from 'react-toastify'
import App from './App.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import GlobalStatus from './components/GlobalStatus.jsx'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/inter/wght-italic.css'
import 'react-toastify/dist/ReactToastify.css'
import './index.css'
import './responsive-utilities.css'
import './App.css'
import './shared-pagination.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/pos-sw.js').catch(() => {
    window.dispatchEvent(new CustomEvent('finstock:offline-shell-error'));
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <GlobalStatus />
      <App />
    </AppErrorBoundary>
    <ToastContainer newestOnTop closeButton pauseOnFocusLoss={false} />
  </React.StrictMode>,
)

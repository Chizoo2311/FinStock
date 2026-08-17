import React from 'react'
import ReactDOM from 'react-dom/client'
import { ToastContainer } from 'react-toastify'
import App from './App.jsx'
import './index.css'
import './responsive-utilities.css'
import './App.css'
import './shared-pagination.css'
import 'react-toastify/dist/ReactToastify.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <ToastContainer newestOnTop closeButton pauseOnFocusLoss={false} />
  </React.StrictMode>,
)

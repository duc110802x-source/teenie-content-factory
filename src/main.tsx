import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ToastProvider } from './ui/kit';
import { scheduleWorker } from './domain/store';
import './styles.css';

// Tiếp tục các lệnh sản xuất còn hàng đợi (worker mô phỏng, 1 item/tick)
scheduleWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider><App /></ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

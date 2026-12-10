import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './components/layout/AppLayout';
import { ResearchPage } from './pages/ResearchPage';
import { PredictionPage } from './pages/PredictionPage';
import { ScreenerPage } from './pages/ScreenerPage';
import { BacktestingPage } from './pages/BacktestingPage';
import { WorkspacePage } from './pages/WorkspacePage';
import './styles.css';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<WorkspacePage />} />
            <Route path="analysis" element={<WorkspacePage analysis />} />
            <Route path="backtesting" element={<BacktestingPage />} />
            <Route path="screener" element={<ScreenerPage />} />
            <Route path="prediction" element={<PredictionPage />} />
            <Route path="research" element={<ResearchPage />} />
            <Route path="data" element={<Navigate to="/?settings=open" replace />} />
            <Route path="settings" element={<Navigate to="/?settings=open" replace />} />
            <Route
              path="*"
              element={
                <div className="not-found">
                  <h1>Page not found</h1>
                  <Link to="/">Return to Supercharts</Link>
                </div>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);

/**
 * AppLayout — authenticated shell layout.
 *
 * Composes Sidebar (responsive mobile drawer) + Topbar + main content area
 * with subtle organic background layers.
 */
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppLayout() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  return (
    <div className="sf-app-layout">
      <Sidebar
        isOpen={isMobileNavOpen}
        onClose={() => setIsMobileNavOpen(false)}
      />
      <div className="sf-app-main">
        <Topbar onMenuClick={() => setIsMobileNavOpen(true)} />
        <main className="sf-app-content">
          <div className="sf-ambient-bg" aria-hidden="true">
            <div className="sf-ambient-blob sf-ambient-blob--1" />
            <div className="sf-ambient-blob sf-ambient-blob--2" />
            <svg
              className="sf-ambient-contour"
              xmlns="http://www.w3.org/2000/svg"
              width="100%"
              height="100%"
              fill="none"
            >
              <defs>
                <pattern
                  id="sf-organic-contour-grid"
                  width="280"
                  height="280"
                  patternUnits="userSpaceOnUse"
                >
                  <path d="M0 70 Q 70 40, 140 70 T 280 70" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  <path d="M0 140 Q 70 110, 140 140 T 280 140" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  <path d="M0 210 Q 70 180, 140 210 T 280 210" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  <circle cx="70" cy="70" r="1" fill="currentColor" />
                  <circle cx="210" cy="210" r="1" fill="currentColor" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#sf-organic-contour-grid)" />
            </svg>
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

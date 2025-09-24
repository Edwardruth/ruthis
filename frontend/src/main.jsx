import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import TestApp from "./TestApp";
import "./styles/app.css";

// Silence noisy console output in production for performance and cleaner UX
if (import.meta?.env?.MODE === 'production') {
  const noop = () => {};
  console.log = noop;
  console.debug = noop;
  console.info = noop;
  // Keep warnings and errors visible
}

console.log('Main.jsx loading...');

try {
  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error('Root element not found');
  }
  
  console.log('Root element found:', rootElement);
  
  const root = createRoot(rootElement);
  console.log('React root created');
  
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  
  console.log('App rendered successfully');
} catch (error) {
  console.error('Error in main.jsx:', error);
  
  // Fallback rendering
  const rootElement = document.getElementById("root");
  if (rootElement) {
    rootElement.innerHTML = `
      <div style="padding: 20px; color: #e6edf3; font-family: Inter, sans-serif;">
        <h1 style="color: #ff4757;">Error Loading App</h1>
        <p>Error: ${error.message}</p>
        <p>Please check the console for more details.</p>
      </div>
    `;
  }
}

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import DataLoader from './DataLoader.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <DataLoader>{data => <App data={data} />}</DataLoader>
  </React.StrictMode>
)

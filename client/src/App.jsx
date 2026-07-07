import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import ApiDocs from './pages/ApiDocs.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        {/* Recovery links land here: /inbox/:id#<token> */}
        <Route path="/inbox/:inboxId" element={<Home />} />
        <Route path="/docs" element={<ApiDocs />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  );
}

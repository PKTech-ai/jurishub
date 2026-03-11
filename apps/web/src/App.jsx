import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import Atendimento from "./pages/Atendimento.jsx";
import CaseDetail from "./pages/CaseDetail.jsx";
import Cases from "./pages/Cases.jsx";
import Chat from "./pages/Chat.jsx";
import Crm from "./pages/Crm.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Deadlines from "./pages/Deadlines.jsx";
import Documents from "./pages/Documents.jsx";
import Finance from "./pages/Finance.jsx";
import Home from "./pages/Home.jsx";
import Jurisprudencia from "./pages/Jurisprudencia.jsx";
import Landing from "./pages/Landing.jsx";
import NotFound from "./pages/NotFound.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/landing" element={<Landing />} />
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/index" replace />} />
          <Route path="/index" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/clientes" element={<Crm />} />
          <Route path="/processos" element={<Cases />} />
          <Route path="/processos/:caseId" element={<CaseDetail />} />
          <Route path="/prazos" element={<Deadlines />} />
          <Route path="/financeiro" element={<Finance />} />
          <Route path="/documentos" element={<Documents />} />
          <Route path="/jurisprudencia" element={<Jurisprudencia />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/atendimento" element={<Atendimento />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

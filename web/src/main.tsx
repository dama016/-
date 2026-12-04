import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { AuthProvider, useAuth } from "./auth";
import { Spinner, ToastProvider } from "./components/ui";
import { tg } from "./lib";
import { Landing } from "./pages/Landing";
import { AuthPage } from "./pages/Auth";
import { Onboarding } from "./pages/Onboarding";
import { Groups } from "./pages/Groups";
import { NewGroup } from "./pages/NewGroup";
import { Join } from "./pages/Join";
import { GroupPage } from "./pages/Group";
import { Wishlist } from "./pages/Wishlist";
import { Recipient } from "./pages/Recipient";
import { Chat } from "./pages/Chat";
import { Reveal } from "./pages/Reveal";
import { Profile } from "./pages/Profile";

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor?.("#0b1530");
  tg.setBackgroundColor?.("#0b1530");
}

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: true } },
});

function Private({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

function App() {
  const { loading } = useAuth();
  if (loading) return <Spinner />;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/join/:code" element={<Join />} />
      <Route path="/onboarding" element={<Private><Onboarding /></Private>} />
      <Route path="/groups" element={<Private><Groups /></Private>} />
      <Route path="/groups/new" element={<Private><NewGroup /></Private>} />
      <Route path="/groups/:id" element={<Private><GroupPage /></Private>} />
      <Route path="/groups/:id/wishlist" element={<Private><Wishlist /></Private>} />
      <Route path="/groups/:id/recipient" element={<Private><Recipient /></Private>} />
      <Route path="/groups/:id/chat/:side" element={<Private><Chat /></Private>} />
      <Route path="/groups/:id/reveal" element={<Private><Reveal /></Private>} />
      <Route path="/profile" element={<Private><Profile /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

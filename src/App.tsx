import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AddCustomer from "./pages/AddCustomer";
import PaymentTracking from "./pages/PaymentTracking";
import PayrollLayout from "./components/payroll/PayrollLayout";
import PayrollOverview from "./pages/payroll/Overview";
import PayrollEmployees from "./pages/payroll/Employees";
import PayrollAttendance from "./pages/payroll/AttendancePage";
import PayrollAdvances from "./pages/payroll/Advances";
import PayrollSalary from "./pages/payroll/Salary";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Protected route component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuth();
  
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  
  return <>{children}</>;
};

const AppRoutes = () => {
  const { isAuthenticated } = useAuth();
  
  return (
    <Routes>
      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/add-customer" element={<ProtectedRoute><AddCustomer /></ProtectedRoute>} />
      <Route path="/payment-tracking" element={<ProtectedRoute><PaymentTracking /></ProtectedRoute>} />
      <Route path="/payroll" element={<ProtectedRoute><PayrollLayout /></ProtectedRoute>}>
        <Route index element={<PayrollOverview />} />
        <Route path="employees" element={<PayrollEmployees />} />
        <Route path="attendance" element={<PayrollAttendance />} />
        <Route path="advances" element={<PayrollAdvances />} />
        <Route path="salary" element={<PayrollSalary />} />
      </Route>
      {/* Old links */}
      <Route path="/add-employee" element={<Navigate to="/payroll/employees" replace />} />
      <Route path="/employee-attendance" element={<Navigate to="/payroll/attendance" replace />} />
      <Route path="/employee-advances" element={<Navigate to="/payroll/advances" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;

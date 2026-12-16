import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import ExpensesPage from './features/expenses';
import InvitePage from './features/invite';
import ItineraryPage from './features/itinerary';
import MapPage from './features/map';
import OverviewPage from './features/overview';
import PackingPage from './features/packing';
import PeoplePage from './features/people';
import SettingsPage from './features/settings';
import { AppShell } from './layouts/AppShell';
import { TripLayout } from './layouts/TripLayout';
import { RequireAuth } from './lib/auth';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SignupPage } from './pages/SignupPage';
import { TripsPage } from './pages/TripsPage';

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <Navigate to="/trips" replace /> },
      { path: '/trips', element: <TripsPage /> },
      { path: '/invite/:token', element: <InvitePage /> },
      {
        path: '/trips/:tripId',
        element: <TripLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'itinerary', element: <ItineraryPage /> },
          { path: 'map', element: <MapPage /> },
          { path: 'expenses', element: <ExpensesPage /> },
          { path: 'packing', element: <PackingPage /> },
          { path: 'people', element: <PeoplePage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}

import { createBrowserRouter } from 'react-router';
import { Layout } from '@/app/Layout';
import { NotFoundPage } from '@/features/not-found/NotFoundPage';
import { ReceivePage } from '@/features/receive/ReceivePage';
import { SendPage } from '@/features/send/SendPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <SendPage /> },
      { path: '/s/:shareId', element: <ReceivePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

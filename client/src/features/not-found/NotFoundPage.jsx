import { MessagePage } from '@/app/MessagePage';

export function NotFoundPage() {
  return (
    <MessagePage title="Page not found" action="Go to the start page">
      There’s nothing at this address. If someone sent you a link, check that you copied all of it.
    </MessagePage>
  );
}

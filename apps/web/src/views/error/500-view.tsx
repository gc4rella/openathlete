import { m } from '@/paraglide/messages';

import { ErrorPage } from './error-page';

export function View500() {
  return (
    <ErrorPage
      code="500"
      title={m.error_page_500_title()}
      description={m.error_page_500_description()}
      showReload
    />
  );
}

import { createApp, lakebase, server } from '@databricks/appkit';
import { setupBudgetRoutes } from './routes/budget-routes';

createApp({
  plugins: [
    lakebase(),
    server(),
  ],
  async onPluginsReady(appkit) {
    await setupBudgetRoutes(appkit);
  },
}).catch(console.error);

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase, getDbEngine } from './db/index.js';
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import organizationsRoutes from './routes/organizations.js';
import customerPortalRoutes from './routes/customerPortal.js';
import meRoutes from './routes/me.js';
import auditRoutes from './routes/audit.js';
import dashboardRoutes from './routes/dashboard.js';
import customerRoutes from './routes/customers.js';
import loanRoutes from './routes/loans.js';
import loanProductRoutes from './routes/loanProducts.js';
import paymentRoutes from './routes/payments.js';
import cashbookRoutes from './routes/cashbook.js';
import communicationRoutes from './routes/communications.js';
import reportRoutes from './routes/reports.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    await initDatabase();
    res.json({ status: 'ok', service: 'FinancePro API', database: getDbEngine() });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api', organizationsRoutes);
app.use('/api', customerPortalRoutes);
app.use('/api/me', meRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/loan-products', loanProductRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/cashbook', cashbookRoutes);
app.use('/api/communications', communicationRoutes);
app.use('/api/reports', reportRoutes);

const isDirectRun =
  process.argv[1] && process.argv[1].endsWith('index.js');

if (!process.env.VERCEL && !process.env.NODE_TEST_CONTEXT && isDirectRun) {
  initDatabase()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`[FinancePro API] Running on http://localhost:${PORT} (${getDbEngine()})`);
      });
    })
    .catch((err) => {
      console.error('[FinancePro API] Startup failed:', err);
      process.exit(1);
    });
}

export default app;

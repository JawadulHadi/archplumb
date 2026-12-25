import express from 'express';
import { invoices } from './invoices';

const router = express.Router();
const app = express();
app.use('/billing', router);

router.get('/invoices', (req, res) => res.json(invoices.list()));
router.post('/invoices', requireAuth, createInvoice);

function requireAuth() {}
function createInvoice() {}

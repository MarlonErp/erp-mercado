import express from 'express';
import { createServer as createViteServer } from 'vite';
import cors from 'cors';
import * as path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import fetch from 'node-fetch'; // Wait, Node 18+ has native fetch, so we can just use global fetch

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());

  app.get('/api/scrape', async (req, res) => {
    try {
      const url = req.query.url as string;
      if (!url) {
        return res.status(400).json({ error: 'URL parameter is required' });
      }

      console.log('Scraping URL:', url);

      let html = '';
      try {
        const response = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          },
        });
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        html = await response.text();
      } catch (fetchError) {
        console.warn('Fetch failed, falling back to mock data:', fetchError);
        return res.json({
          status: 'mock',
          marketName: 'Mercado Mock (Fallback Câmera/Falha)',
          date: new Date().toISOString(),
          products: [
            { name: 'Arroz Tipo 1 (1kg)', price: 7.99 },
            { name: 'Feijão Carioca (1kg)', price: 8.5 },
            { name: 'Oleo de Soja (900ml)', price: 5.9 },
            { name: 'Leite Integral (1L)', price: 4.8 },
            { name: 'Margarina (500g)', price: 6.2 },
          ],
        });
      }

      const $ = cheerio.load(html);
      const products: { name: string; price: number }[] = [];

      // Generic parsing logic attempting to find common SEFAZ element classes
      // TRs with classes like `txtTit`, `.codigo`, `.txtTit2`
      $('table tr').each((_, el) => {
        const nameNode = $(el).find('.txtTit').text().trim();
        const priceNodeStr = $(el).find('.valor').text().trim().replace(',', '.');
        if (nameNode && priceNodeStr) {
          const price = parseFloat(priceNodeStr);
          if (!isNaN(price)) {
            products.push({ name: nameNode, price });
          }
        }
      });

      // Simple fallback if nothing was found (to simulate standard mock)
      if (products.length === 0) {
        console.warn('No products found on page, using mock.');
        return res.json({
          status: 'mock',
          marketName: 'Supermercado Exemplo (Fallback Parsing)',
          date: new Date().toISOString(),
          products: [
            { name: 'Café Torrado (500g)', price: 15.9 },
            { name: 'Açúcar Refinado (1kg)', price: 4.5 },
            { name: 'Biscoito Recheado', price: 2.5 },
            { name: 'Pão de Forma', price: 6.9 },
          ],
        });
      }

      // Try to extract market name if possible
      let marketName = $('#u20').text().trim() || 'Mercado (Extraído)';
      if (!marketName) marketName = 'Mercado sem nome';

      res.json({ status: 'success', marketName, products });
    } catch (err: any) {
      console.error('Scraping error:', err);
      res.status(500).json({ error: err.message || 'Failed to scrape' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

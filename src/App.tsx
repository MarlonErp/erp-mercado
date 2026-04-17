import { useState, useEffect } from 'react';
import { Camera, Code, QrCode, Store, Calendar, ShoppingCart, Loader2, Trash2 } from 'lucide-react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import ReactMarkdown from 'react-markdown';
import toast, { Toaster } from 'react-hot-toast';
import { flutterCodeMarkdown } from './flutterCode';
import { format } from 'date-fns'; // wait I need date-fns, let me use raw Date instead

export default function App() {
  const [activeTab, setActiveTab] = useState<'app' | 'code'>('app');

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text font-sf">
      <Toaster position="top-center" />
      
      {/* Header Tabs */}
      <div className="bg-white border-b border-brand-divider sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 flex justify-between items-center h-16">
          <div className="flex items-center gap-2 font-bold text-lg text-brand-primary">
            <QrCode className="w-6 h-6" />
            NFC-e Scanner
          </div>
          <div className="flex bg-brand-divider p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('app')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'app' ? 'bg-white shadow-sm text-brand-primary' : 'text-brand-sub hover:text-brand-text'
              }`}
            >
              <Camera className="w-4 h-4" /> Web Prototype
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'code' ? 'bg-white shadow-sm text-brand-primary' : 'text-brand-sub hover:text-brand-text'
              }`}
            >
              <Code className="w-4 h-4" /> Flutter Code
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {activeTab === 'app' ? <WebAppPrototype /> : <FlutterCodeViewer />}
      </main>
    </div>
  );
}

function FlutterCodeViewer() {
  return (
    <div className="bg-white rounded-[12px] shadow-[0_2px_4px_rgba(0,0,0,0.02)] border border-brand-divider p-6 sm:p-8 markdown-body prose max-w-none">
      <ReactMarkdown>{flutterCodeMarkdown}</ReactMarkdown>
    </div>
  );
}

function WebAppPrototype() {
  const [marketName, setMarketName] = useState(() => localStorage.getItem('nfce_marketName') || '');
  const [date, setDate] = useState(() => localStorage.getItem('nfce_date') || new Date().toISOString().split('T')[0]);
  const [isScanning, setIsScanning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [products, setProducts] = useState<{name: string, price: number}[]>(() => {
    const saved = localStorage.getItem('nfce_products');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('nfce_marketName', marketName);
  }, [marketName]);

  useEffect(() => {
    localStorage.setItem('nfce_date', date);
  }, [date]);

  useEffect(() => {
    localStorage.setItem('nfce_products', JSON.stringify(products));
  }, [products]);

  const clearData = () => {
    if (window.confirm('Tem certeza que deseja limpar todos os dados salvos?')) {
      setMarketName('');
      setDate(new Date().toISOString().split('T')[0]);
      setProducts([]);
      localStorage.removeItem('nfce_marketName');
      localStorage.removeItem('nfce_date');
      localStorage.removeItem('nfce_products');
      toast.success('Dados apagados com sucesso.');
    }
  };

  // We initialize the scanner when isScanning is true
  const startScanner = () => {
    setIsScanning(true);
    // Initialize html5-qrcode in a timeout to let UI mount
    setTimeout(() => {
      const scanner = new Html5QrcodeScanner(
        "reader",
        { fps: 10, qrbox: {width: 250, height: 250} },
        false
      );

      scanner.render((decodedText) => {
        scanner.clear();
        setIsScanning(false);
        handleScannedUrl(decodedText);
      }, (error) => {
        // ignore periodic scan errors
      });
    }, 100);
  };

  const handleScannedUrl = async (url: string) => {
    // Validate if it's a URL
    if (!url.startsWith('http')) {
      toast.error('QR Code lido não parece ser uma URL válida da NFC-e.');
      return;
    }

    setIsLoading(true);
    toast.loading('Extraindo dados da SEFAZ...', { id: 'scrape' });

    try {
      const apiUrl = `/api/scrape?url=encodeURIComponent(url)`;
      // actually we need to use encodeURIComponent properly
      const res = await fetch(`/api/scrape?url=${encodeURIComponent(url)}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Erro desconhecido');

      setMarketName(data.marketName || 'Mercado Mapeado');
      if (data.products) {
         setProducts(data.products);
         toast.success('Produtos extraídos com sucesso!', { id: 'scrape' });
      } else {
         toast.error('Não foi possível encontrar produtos no recibo.', { id: 'scrape' });
      }

    } catch (err: any) {
      toast.error('Erro na extração: ' + err.message, { id: 'scrape' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div className="bg-white p-5 rounded-[12px] shadow-[0_2px_4px_rgba(0,0,0,0.02)] border border-brand-divider space-y-5">
        <div>
          <label className="block text-[11px] uppercase text-brand-sub font-bold mb-[6px]">Nome do Mercado</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Store className="h-5 w-5 text-brand-sub opacity-70" />
            </div>
            <input
              type="text"
              className="block w-full pl-10 pr-3 py-3 bg-white border-[1.5px] border-brand-divider rounded-lg text-[14px] text-brand-text focus:outline-none focus:border-brand-primary placeholder:text-brand-sub"
              placeholder="Mercado X"
              value={marketName}
              onChange={e => setMarketName(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] uppercase text-brand-sub font-bold mb-[6px]">Data da Compra</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Calendar className="h-5 w-5 text-brand-sub opacity-70" />
            </div>
            <input
              type="date"
              className="block w-full pl-10 pr-3 py-3 bg-white border-[1.5px] border-brand-divider rounded-lg text-[14px] text-brand-text focus:outline-none focus:border-brand-primary text-brand-primary font-medium"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {isScanning ? (
        <div className="bg-white p-5 rounded-[12px] shadow-[0_2px_4px_rgba(0,0,0,0.02)] border border-brand-divider overflow-hidden">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-semibold text-brand-text">Câmera</h3>
            <button 
              onClick={() => setIsScanning(false)}
              className="text-sm text-red-600 font-medium hover:opacity-80"
            >
              Cancelar
            </button>
          </div>
          <div id="reader" className="w-full rounded-lg overflow-hidden bg-black object-cover"></div>
        </div>
      ) : (
        <button
          onClick={startScanner}
          disabled={isLoading}
          className="w-full flex items-center justify-center gap-2 bg-brand-accent text-white px-4 py-4 rounded-[28px] font-bold shadow-[0_4px_12px_rgba(54,179,126,0.4)] hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-70"
        >
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <QrCode className="w-5 h-5" />}
          {isLoading ? 'Extraindo...' : 'Ler QR Code da NFC-e'}
        </button>
      )}

      {/* Try with Mock (Fallback for Demo) */}
      {!isScanning && !isLoading && products.length === 0 && (
         <button
         onClick={() => handleScannedUrl("https://www.example.com/nfce-mock")}
         className="w-full flex items-center justify-center gap-2 bg-transparent text-brand-sub border-[1.5px] border-brand-divider px-4 py-3 rounded-[28px] font-medium hover:bg-brand-divider/50 transition-colors"
       >
         Testar com URL Mock (Sem Câmera)
       </button>
      )}

      {/* Receipts List */}
      <div className="mt-8">
        <div className="border-b-2 border-brand-primary pb-1 mb-4 flex justify-between items-center">
          <h3 className="text-[13px] text-brand-primary uppercase font-bold flex items-center gap-2">
            <ShoppingCart className="w-4 h-4" /> Itens Extraídos
          </h3>
          <div className="flex items-center gap-2">
            {(products.length > 0 || marketName !== '') && (
              <button 
                onClick={clearData}
                className="text-brand-sub hover:text-red-500 transition-colors p-1 rounded-md"
                title="Limpar todos os dados"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <span className="bg-brand-badge-bg text-brand-badge-text text-[10px] px-2 py-0.5 rounded-[4px] font-bold">
              {products.length} {products.length === 1 ? 'ITEM' : 'ITENS'}
            </span>
          </div>
        </div>
        
        {products.length === 0 ? (
          <div className="bg-white border border-brand-divider border-dashed rounded-lg p-8 text-center text-brand-sub text-sm shadow-[0_2px_4px_rgba(0,0,0,0.02)]">
            Nenhum produto extraído ainda.<br/>Escaneie um QR Code válido para popular a lista.
          </div>
        ) : (
          <div className="space-y-2">
            {products.map((p, i) => (
              <div key={i} className="bg-white p-3 rounded-lg shadow-[0_2px_4px_rgba(0,0,0,0.02)] border-l-4 border-l-brand-accent flex justify-between items-center">
                <span className="text-[13px] font-medium text-brand-text line-clamp-2 pr-4">{p.name}</span>
                <span className="text-[13px] font-bold text-brand-text whitespace-nowrap">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(p.price)}
                </span>
              </div>
            ))}
            <div className="text-center pt-4 mt-2">
              <p className="text-[11px] text-brand-sub uppercase font-bold tracking-wide">
                Total Extraído: <b className="text-[13px] text-brand-text font-black ml-1">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                    products.reduce((acc, p) => acc + p.price, 0)
                  )}
                </b>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


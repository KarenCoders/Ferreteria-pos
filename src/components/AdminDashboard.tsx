import React, { useState, useEffect } from 'react';
import { db, type LocalProduct, type LocalSale, type LocalSaleItem } from '../db';
import { useRole } from '../RoleContext';
import {
  TrendingUp,
  DollarSign,
  AlertTriangle,
  Package,
  Edit,
  Plus,
  Trash2,
  Settings,
  X,
  RefreshCw,
  Search,
  CheckCircle,
  FileSpreadsheet
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const {
    whatsappWebhookUrl,
    updateWebhookUrl,
    whatsappPhone,
    whatsappApikey,
    updateWhatsappPhoneSettings,
    activeAlerts,
    refreshPendingCount
  } = useRole();

  // Inventory states
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // KPI states
  const [totalSalesVal, setTotalSalesVal] = useState(0);
  const [netProfitVal, setNetProfitVal] = useState(0);
  const [totalProductsVal, setTotalProductsVal] = useState(0);
  
  // CRUD Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<LocalProduct | null>(null);
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [priceBuy, setPriceBuy] = useState('');
  const [priceSell, setPriceSell] = useState('');
  const [stock, setStock] = useState('');
  const [minStock, setMinStock] = useState('');
  
  // Settings states
  const [webhookInput, setWebhookInput] = useState(whatsappWebhookUrl);
  const [phoneInput, setPhoneInput] = useState(whatsappPhone);
  const [apikeyInput, setApikeyInput] = useState(whatsappApikey);
  const [returnDays, setReturnDays] = useState('30');
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState(false);

  useEffect(() => {
    setWebhookInput(whatsappWebhookUrl);
    setPhoneInput(whatsappPhone);
    setApikeyInput(whatsappApikey);
  }, [whatsappWebhookUrl, whatsappPhone, whatsappApikey]);

  // Load products and stats
  useEffect(() => {
    fetchData();
  }, [searchQuery]);

  const fetchData = async () => {
    // 0. Fetch return days limit
    const rDays = await db.app_settings.get('return_days_limit');
    if (rDays) {
      setReturnDays(rDays.value.toString());
    }

    // 1. Fetch products
    let allProducts = await db.products.toArray();
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      allProducts = allProducts.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.codigo_barras.includes(q) ||
          p.categoria.toLowerCase().includes(q)
      );
    }
    setProducts(allProducts);

    // 2. Fetch stats
    const allSales = await db.sales_history.toArray();
    
    // Calculate total sales
    const salesSum = allSales.reduce((sum, s) => sum + s.total, 0);
    setTotalSalesVal(salesSum);

    // Calculate net profits: (sale_price - buy_price) * quantity for each item
    let profitsSum = 0;
    
    // Create a product ID to purchase price cache map for quick lookups
    const prodMap = new Map<string, number>();
    const dbProds = await db.products.toArray();
    dbProds.forEach((p) => prodMap.set(p.id, p.precio_compra));

    // Fallback dictionary for seeded sales in history that might not be in the current catalog
    const fallbackBuyPrices: Record<string, number> = {
      'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11': 85.00,
      'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22': 35.00,
      'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33': 55.00,
      'd3eebc99-9c0b-4ef8-bb6d-6bb9bd380a44': 180.00,
      'e4eebc99-9c0b-4ef8-bb6d-6bb9bd380a55': 1850.00,
      'f5eebc99-9c0b-4ef8-bb6d-6bb9bd380a66': 14.50,
      'a6eebc99-9c0b-4ef8-bb6d-6bb9bd380a77': 90.00,
      'b7eebc99-9c0b-4ef8-bb6d-6bb9bd380a88': 110.00,
      'c8eebc99-9c0b-4ef8-bb6d-6bb9bd380a99': 40.00,
      'd9eebc99-9c0b-4ef8-bb6d-6bb9bd380b00': 68.00
    };

    allSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const buyPrice = prodMap.get(item.producto_id) || fallbackBuyPrices[item.producto_id] || (item.precio_unitario * 0.6); // fallback buy cost is 60% of sell price
        const itemProfit = (item.precio_unitario - buyPrice) * item.cantidad;
        profitsSum += itemProfit;
      });
    });
    setNetProfitVal(profitsSum);

    // Total products in catalog count
    const totalProdCount = await db.products.count();
    setTotalProductsVal(totalProdCount);
  };

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setName('');
    setBarcode('');
    setCategory('Herramientas Manuales');
    setPriceBuy('');
    setPriceSell('');
    setStock('');
    setMinStock('5');
    setShowModal(true);
  };

  const handleOpenEditModal = (product: LocalProduct) => {
    setEditingProduct(product);
    setName(product.nombre);
    setBarcode(product.codigo_barras);
    setCategory(product.categoria);
    setPriceBuy(product.precio_compra.toString());
    setPriceSell(product.precio_venta.toString());
    setStock(product.stock.toString());
    setMinStock(product.stock_minimo_alerta.toString());
    setShowModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    const productData: Omit<LocalProduct, 'id'> = {
      nombre: name,
      codigo_barras: barcode,
      categoria: category,
      precio_compra: parseFloat(priceBuy),
      precio_venta: parseFloat(priceSell),
      stock: parseInt(stock),
      stock_minimo_alerta: parseInt(minStock),
      updated_at: new Date().toISOString()
    };

    if (editingProduct) {
      // Edit
      await db.products.update(editingProduct.id, productData);
    } else {
      // Add
      const newId = crypto.randomUUID();
      await db.products.put({ id: newId, ...productData });
    }

    setShowModal(false);
    fetchData();
  };

  const handleDeleteProduct = async (id: string) => {
    if (confirm('¿Estás seguro de que deseas eliminar este producto?')) {
      await db.products.delete(id);
      fetchData();
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateWebhookUrl(webhookInput);
    await updateWhatsappPhoneSettings(phoneInput, apikeyInput);
    await db.app_settings.put({ key: 'return_days_limit', value: parseInt(returnDays) || 30 });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
  };

  // Seeding 30+ transactions across different dates and peak hours for graphs
  const handleSeedDemoData = async () => {
    setIsSeeding(true);
    setSeedSuccess(false);

    try {
      const catalog = await db.products.toArray();
      if (catalog.length === 0) {
        alert('El catálogo de productos está vacío. Agrega algunos productos antes de simular.');
        setIsSeeding(false);
        return;
      }

      // We will generate 40 sales distributed over the last 30 days
      const sales: LocalSale[] = [];
      const paymentMethods: Array<'Efectivo' | 'Tarjeta' | 'Transferencia'> = [
        'Efectivo', 'Efectivo', 'Efectivo', 'Tarjeta', 'Tarjeta', 'Transferencia'
      ];
      
      const cashiers = ['Carlos Gómez', 'Laura R.', 'Administrador'];
      const now = new Date();

      for (let i = 1; i <= 45; i++) {
        // Random date within last 30 days
        const dateOffsetDays = Math.floor(Math.random() * 30);
        
        // Emulate peak transactional hours (mostly around 10am-1pm and 4pm-7pm)
        const hourWeights = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
        const peakWeight = Math.random();
        let hour = 12;
        if (peakWeight < 0.4) {
          // Peak morning: 10am - 12pm
          hour = 10 + Math.floor(Math.random() * 3);
        } else if (peakWeight < 0.8) {
          // Peak afternoon: 4pm - 6pm
          hour = 16 + Math.floor(Math.random() * 3);
        } else {
          // Other operational hours
          hour = hourWeights[Math.floor(Math.random() * hourWeights.length)];
        }

        const minute = Math.floor(Math.random() * 60);
        const saleDate = new Date(now.getTime());
        saleDate.setDate(now.getDate() - dateOffsetDays);
        saleDate.setHours(hour, minute, 0, 0);

        // Pick 1 to 4 random products for the cart
        const saleItems: LocalSaleItem[] = [];
        const itemsCount = 1 + Math.floor(Math.random() * 4);
        let saleTotal = 0;

        // Shuffle catalog to pick unique items
        const shuffledCatalog = [...catalog].sort(() => 0.5 - Math.random());
        const selectedProducts = shuffledCatalog.slice(0, Math.min(itemsCount, catalog.length));

        selectedProducts.forEach((prod) => {
          const qty = 1 + Math.floor(Math.random() * 2);
          const itemSubtotal = prod.precio_venta * qty;
          
          saleItems.push({
            producto_id: prod.id,
            nombre: prod.nombre,
            cantidad: qty,
            precio_unitario: prod.precio_venta,
            subtotal: itemSubtotal
          });
          saleTotal += itemSubtotal;
        });

        // Calculate 16% IVA
        const finalTotal = parseFloat((saleTotal * 1.16).toFixed(2));

        sales.push({
          id: crypto.randomUUID(),
          folio: i, // Incremental serial numbers
          cajero_nombre: cashiers[Math.floor(Math.random() * cashiers.length)],
          fecha: saleDate.toISOString(),
          metodo_pago: paymentMethods[Math.floor(Math.random() * paymentMethods.length)],
          total: finalTotal,
          items: saleItems,
          sincronizado_offline: false
        });
      }

      // Add to sales history
      await db.sales_history.bulkPut(sales);
      
      setSeedSuccess(true);
      fetchData();
      refreshPendingCount();
    } catch (err) {
      console.error(err);
      alert('Error al generar la simulación.');
    } finally {
      setIsSeeding(false);
      setTimeout(() => setSeedSuccess(false), 4000);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans">
      
      {/* 4 Neon Metric Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        
        {/* Total Sales KPI Card */}
        <div className="p-5 rounded-2xl border transition-all duration-300 dark:bg-zinc-900/60 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm flex items-center gap-4">
          <div className="p-3 rounded-xl dark:bg-cyan-950/40 dark:text-cyan-400 dark:border dark:border-cyan-800/30 bg-cyan-50 text-cyan-600">
            <DollarSign size={24} />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400">Total Ventas</span>
            <h3 className="text-xl font-extrabold font-mono dark:text-white text-zinc-950 mt-0.5">
              ${totalSalesVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h3>
          </div>
        </div>

        {/* Net Profit KPI Card */}
        <div className="p-5 rounded-2xl border transition-all duration-300 dark:bg-zinc-900/60 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm flex items-center gap-4">
          <div className="p-3 rounded-xl dark:bg-emerald-950/40 dark:text-emerald-400 dark:border dark:border-emerald-800/30 bg-emerald-50 text-emerald-600">
            <TrendingUp size={24} />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400">Ganancia Neta</span>
            <h3 className="text-xl font-extrabold font-mono text-emerald-500 mt-0.5">
              ${netProfitVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h3>
          </div>
        </div>

        {/* Low Stock Alerts KPI Card */}
        <div className={`p-5 rounded-2xl border transition-all duration-300 bg-white border-zinc-200 shadow-sm flex items-center gap-4
          ${activeAlerts.length > 0 
            ? 'dark:bg-red-950/10 dark:border-red-900/60 dark:text-red-400 animate-neon-pulse' 
            : 'dark:bg-zinc-900/60 dark:border-zinc-800'
          }`}
        >
          <div className={`p-3 rounded-xl ${activeAlerts.length > 0 ? 'dark:bg-red-950/50 dark:text-red-400 bg-red-50 text-red-600' : 'dark:bg-zinc-950 bg-zinc-50 dark:text-zinc-500 text-zinc-400'}`}>
            <AlertTriangle size={24} />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400">Alertas de Stock</span>
            <h3 className={`text-xl font-extrabold font-mono mt-0.5 ${activeAlerts.length > 0 ? 'text-red-500' : 'dark:text-white text-zinc-950'}`}>
              {activeAlerts.length} Críticas
            </h3>
          </div>
        </div>

        {/* Total catalog items KPI Card */}
        <div className="p-5 rounded-2xl border transition-all duration-300 dark:bg-zinc-900/60 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm flex items-center gap-4">
          <div className="p-3 rounded-xl dark:bg-zinc-950 dark:text-zinc-400 bg-zinc-50 text-zinc-600">
            <Package size={24} />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider dark:text-zinc-500 text-zinc-400">Productos</span>
            <h3 className="text-xl font-extrabold font-mono dark:text-white text-zinc-950 mt-0.5">
              {totalProductsVal} Catálogos
            </h3>
          </div>
        </div>

      </div>

      {/* Grid: Alert Stock list & settings webhook config */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        
        {/* Left: low stock flashing list */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-4 flex items-center gap-2 font-mono">
              <AlertTriangle className="text-red-500" size={16} /> Alertas de Stock Bajo Crítico
            </h2>
            
            {products.filter((p) => p.stock <= p.stock_minimo_alerta).length === 0 ? (
              <div className="text-center py-6 text-zinc-400 dark:text-zinc-600 flex items-center justify-center gap-2">
                <CheckCircle size={16} className="text-emerald-500" />
                <span className="text-sm font-medium">Todo en orden. No hay stock bajo crítico.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[220px] overflow-y-auto pr-1">
                {products
                  .filter((p) => p.stock <= p.stock_minimo_alerta)
                  .map((product) => (
                    <div
                      key={product.id}
                      className="p-3 rounded-xl border flex items-center justify-between transition-all duration-300 dark:bg-zinc-950/80 dark:border-red-900/30 bg-red-50/30 border-red-100"
                    >
                      <div className="flex flex-col pr-2 truncate">
                        <span className="text-xs font-bold dark:text-white text-zinc-800 truncate">{product.nombre}</span>
                        <span className="text-[10px] dark:text-zinc-500 text-zinc-400 mt-0.5">Cat: {product.categoria}</span>
                      </div>
                      <div className="text-right flex flex-col shrink-0">
                        <span className="text-xs font-extrabold text-red-500 font-mono">
                          Stock: {product.stock}
                        </span>
                        <span className="text-[9px] dark:text-zinc-500 text-zinc-400 mt-0.5 font-mono">
                          Alerta: {product.stock_minimo_alerta}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Automation webhooks configuration */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 flex items-center gap-2 font-mono">
              <Settings size={16} className="text-cyan-500" /> Automatización y Webhooks
            </h2>
            
            {/* Seed mock button */}
            <div className="p-3.5 rounded-xl dark:bg-zinc-950 bg-zinc-50 border dark:border-zinc-850 border-zinc-200">
              <span className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500">
                Poblar de Datos para Análisis
              </span>
              <p className="text-[10px] mt-1 dark:text-zinc-500 text-zinc-400">
                Genera al instante 45 ventas simuladas distribuidas en los últimos 30 días para probar las gráficas de balances, métodos de pago y horas pico.
              </p>
              
              <button
                type="button"
                onClick={handleSeedDemoData}
                disabled={isSeeding}
                className="mt-3 w-full py-2 px-3 rounded-lg text-xs font-bold uppercase transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer
                  dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400 dark:disabled:bg-zinc-850 dark:disabled:text-zinc-500
                  bg-cyan-600 text-white hover:bg-cyan-700 disabled:bg-zinc-100"
              >
                {isSeeding ? (
                  <>
                    <RefreshCw size={12} className="animate-spin" /> Simulando...
                  </>
                ) : (
                  <>
                    <FileSpreadsheet size={12} /> Generar Historial Demo
                  </>
                )}
              </button>

              {seedSuccess && (
                <div className="mt-2 text-[10px] text-center text-emerald-500 font-semibold">
                  ✓ ¡45 ventas agregadas al historial local!
                </div>
              )}
            </div>

            {/* Webhook and Policy form input */}
            <form onSubmit={handleSaveWebhook} className="space-y-4">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="phone-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                    Número de WhatsApp (CallMeBot)
                  </label>
                  <input
                    id="phone-input"
                    type="text"
                    placeholder="+5219515035167"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500 transition-all font-mono text-xs
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                  <span className="text-[9px] dark:text-zinc-500 text-zinc-400 mt-1 block">
                    Ej: <code>+5219515035167</code>. Para recibir alertas gratuitas, envía <code>I allow callmebot to send me messages</code> al +34 644 19 32 35 en WhatsApp.
                  </span>
                </div>

                <div>
                  <label htmlFor="apikey-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                    CallMeBot API Key (Opcional)
                  </label>
                  <input
                    id="apikey-input"
                    type="password"
                    placeholder="Tu clave CallMeBot..."
                    value={apikeyInput}
                    onChange={(e) => setApikeyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500 transition-all font-mono text-xs
                      dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                  <span className="text-[9px] dark:text-zinc-500 text-zinc-400 mt-1 block">
                    La API Key provista por el bot. Se usará <code>999999</code> de prueba si queda vacío.
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="webhook-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                  URL de Webhook Genérico (WhatsApp / Make / Zapier)
                </label>
                <input
                  id="webhook-input"
                  type="url"
                  placeholder="https://make.com/webhooks/low-stock..."
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500 transition-all font-mono text-xs
                    dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                    bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500 placeholder-zinc-500"
                />
              </div>

              <div>
                <label htmlFor="return-days-input" className="block text-xs font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1.5">
                  Plazo Máximo de Devoluciones (Días)
                </label>
                <input
                  id="return-days-input"
                  type="number"
                  min="1"
                  required
                  placeholder="30"
                  value={returnDays}
                  onChange={(e) => setReturnDays(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500 transition-all font-mono text-xs
                    dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:focus:border-cyan-500
                    bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2 px-3 text-xs font-bold uppercase rounded-lg cursor-pointer
                  dark:bg-zinc-850 dark:text-white dark:hover:bg-zinc-800 border dark:border-zinc-700
                  bg-zinc-200 text-zinc-800 hover:bg-zinc-350 border-zinc-300"
              >
                Guardar Configuración
              </button>

              {settingsSaved && (
                <div className="text-[10px] text-center text-emerald-500 font-semibold animate-fade-in">
                  ✓ Configuración guardada localmente
                </div>
              )}
            </form>
          </div>
        </div>

      </div>

      {/* CRUD Product Inventory List */}
      <div className="rounded-2xl p-6 border transition-colors duration-300 dark:bg-zinc-900/40 dark:border-zinc-800 bg-white border-zinc-200 shadow-sm">
        
        {/* Table header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold tracking-tight dark:text-white text-zinc-900">
              Inventario de Productos
            </h2>
            <p className="text-xs dark:text-zinc-500 text-zinc-400 mt-0.5">
              Administración general, stock de seguridad y precios de compra/venta
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Search filter input */}
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none dark:text-zinc-500 text-zinc-400">
                <Search size={14} />
              </span>
              <input
                type="text"
                placeholder="Filtrar catálogo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-cyan-500 text-xs
                  dark:bg-zinc-950 dark:border-zinc-800 dark:text-white dark:placeholder-zinc-600
                  bg-zinc-50 border-zinc-200 text-zinc-850 placeholder-zinc-400"
              />
            </div>

            {/* Create Product Button */}
            <button
              onClick={handleOpenAddModal}
              className="py-1.5 px-3 rounded-lg text-xs font-bold uppercase transition-all duration-200 flex items-center gap-1.5 cursor-pointer
                dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400 bg-cyan-600 text-white hover:bg-cyan-700"
            >
              <Plus size={14} /> Nuevo Producto
            </button>
          </div>
        </div>

        {/* Product Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b dark:border-zinc-800 border-zinc-200 dark:text-zinc-400 text-zinc-500 uppercase tracking-wider font-mono">
                <th className="py-3 px-4 font-bold">Código</th>
                <th className="py-3 px-4 font-bold">Nombre del Producto</th>
                <th className="py-3 px-4 font-bold">Categoría</th>
                <th className="py-3 px-4 font-bold text-right">P. Compra</th>
                <th className="py-3 px-4 font-bold text-right">P. Venta</th>
                <th className="py-3 px-4 font-bold text-center">Stock</th>
                <th className="py-3 px-4 font-bold text-center">Mín. Alerta</th>
                <th className="py-3 px-4 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-zinc-850 divide-zinc-100">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500">
                    No se encontraron productos en el inventario.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const isLowStock = product.stock <= product.stock_minimo_alerta;
                  return (
                    <tr
                      key={product.id}
                      className={`hover:dark:bg-zinc-800/40 hover:bg-zinc-50/50 transition-colors
                        ${isLowStock ? 'dark:bg-red-950/5 bg-red-50/20' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono font-medium dark:text-zinc-300 text-zinc-700">{product.codigo_barras}</td>
                      <td className="py-3 px-4 font-bold dark:text-white text-zinc-900">{product.nombre}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase dark:bg-zinc-800 dark:text-zinc-300 bg-zinc-100 text-zinc-600">
                          {product.categoria}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono dark:text-zinc-400 text-zinc-650">${product.precio_compra.toFixed(2)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold dark:text-emerald-400 text-emerald-700">${product.precio_venta.toFixed(2)}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={`font-mono font-bold py-1 px-2.5 rounded text-xs
                          ${isLowStock 
                            ? 'text-red-500 dark:bg-red-950/50 bg-red-100 animate-pulse' 
                            : 'dark:text-zinc-300 text-zinc-800 dark:bg-zinc-950 bg-zinc-100'
                          }`}
                        >
                          {product.stock}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono dark:text-zinc-500 text-zinc-400">{product.stock_minimo_alerta}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditModal(product)}
                            className="p-1 rounded dark:hover:bg-zinc-750 hover:bg-zinc-200 dark:text-cyan-400 text-cyan-700 cursor-pointer"
                            title="Editar Producto"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(product.id)}
                            className="p-1 rounded dark:hover:bg-zinc-750 hover:bg-zinc-200 dark:text-red-400 text-red-700 cursor-pointer"
                            title="Eliminar Producto"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CRUD Product Modal Dialog Overlay */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border transition-all duration-300 overflow-hidden shadow-2xl
            dark:bg-zinc-900 dark:border-zinc-800 dark:text-white bg-white border-zinc-200 text-zinc-900">
            
            <div className="px-6 py-4 border-b dark:border-zinc-800 border-zinc-200 flex items-center justify-between">
              <h3 className="font-extrabold text-sm uppercase font-mono tracking-wider">
                {editingProduct ? 'Editar Producto' : 'Crear Nuevo Producto'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded hover:dark:bg-zinc-800 hover:bg-zinc-100 dark:text-zinc-500 text-zinc-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              
              {/* Product Name */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                  Nombre del Producto
                </label>
                <input
                  type="text"
                  required
                  placeholder="ej. Pinzas de Punta Truper 8 pulgadas"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500
                    dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                    bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                />
              </div>

              {/* Barcode & Category */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Código de Barras
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="7501206..."
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  >
                    <option value="Herramientas Manuales">Herramientas Manuales</option>
                    <option value="Herramientas Eléctricas">Herramientas Eléctricas</option>
                    <option value="Medición">Medición</option>
                    <option value="Abrasivos">Abrasivos</option>
                    <option value="Fijaciones">Fijaciones</option>
                    <option value="Pinturas">Pinturas</option>
                    <option value="Jardinería">Jardinería</option>
                    <option value="Plomería">Plomería</option>
                  </select>
                </div>
              </div>

              {/* Buying / Selling Prices */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Precio Compra ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={priceBuy}
                    onChange={(e) => setPriceBuy(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Precio Venta ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={priceSell}
                    onChange={(e) => setPriceSell(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Stock levels configuration */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Stock Disponible
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider dark:text-zinc-400 text-zinc-500 mb-1">
                    Mínimo Alerta Stock
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="5"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-cyan-500
                      dark:bg-zinc-950 dark:border-zinc-850 dark:text-white dark:focus:border-cyan-500
                      bg-zinc-50 border-zinc-200 text-zinc-800 focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t dark:border-zinc-800 border-zinc-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="py-2 px-4 rounded-lg text-xs font-bold uppercase cursor-pointer
                    dark:bg-zinc-850 dark:text-zinc-400 dark:hover:bg-zinc-800 bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="py-2 px-4 rounded-lg text-xs font-bold uppercase cursor-pointer
                    dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400 bg-cyan-600 text-white hover:bg-cyan-700"
                >
                  Guardar Producto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

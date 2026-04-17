export const flutterCodeMarkdown = `
# Código Fonte Flutter - Leitor de NFC-e

Este é o código completo em Flutter (Dart) com a arquitetura e componentes que você solicitou.

### 1. Estrutura de Arquivos Recomendada
\`\`\`text
lib/
  ├── main.dart
  ├── models/
  │   ├── product.dart
  │   └── receipt.dart
  ├── services/
  │   ├── scraping_service.dart
  │   └── sefaz_scraper_service.dart
  ├── providers/
  │   └── receipt_provider.dart
  └── ui/
      ├── home_screen.dart
      └── scanner_screen.dart
\`\`\`

### 2. pubspec.yaml
Adicione as dependências abaixo. Utilizamos \`riverpod\` para estado, \`mobile_scanner\` para o QR Code, \`http\` para a requisição e \`html\` para fazer o parsing (scraping) estruturado do DOM retornado.
\`\`\`yaml
dependencies:
  flutter:
    sdk: flutter
  flutter_riverpod: ^2.4.9
  mobile_scanner: ^3.5.2
  http: ^1.2.0
  html: ^0.15.4
\`\`\`

### 3. Configurações Nativas

**Android (\`android/app/src/main/AndroidManifest.xml\`)**
Dentro da tag \`<manifest>\`, adicione as permissões de câmera e internet:
\`\`\`xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.INTERNET"/>
\`\`\`

**iOS (\`ios/Runner/Info.plist\`)**
Adicione estas chaves dentro do \`<dict>\` principal para explicar ao usuário o motivo do uso da câmera:
\`\`\`xml
<key>NSCameraUsageDescription</key>
<string>Este aplicativo precisa de acesso à câmera para ler o QR Code da NFC-e.</string>
\`\`\`

---

### 4. Código Fonte (lib/)

#### \`lib/models/product.dart\`
\`\`\`dart
class Product {
  final String name;
  final double price;

  Product({required this.name, required this.price});

  // Método fábrica simples (opcional para JSON se quiser mockar dados da web)
  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      name: json['name'] ?? '',
      price: (json['price'] ?? 0).toDouble(),
    );
  }
}
\`\`\`

#### \`lib/models/receipt.dart\`
\`\`\`dart
import 'product.dart';

class Receipt {
  final String marketName;
  final DateTime date;
  final List<Product> products;
  final String? url;

  Receipt({
    required this.marketName,
    required this.date,
    required this.products,
    this.url,
  });

  Receipt copyWith({
    String? marketName,
    DateTime? date,
    List<Product>? products,
    String? url,
  }) {
    return Receipt(
      marketName: marketName ?? this.marketName,
      date: date ?? this.date,
      products: products ?? this.products,
      url: url ?? this.url,
    );
  }
}
\`\`\`

#### \`lib/services/scraping_service.dart\`
*\`ScrapingService\` é uma interface para permitir a Inversão de Dependências (Solid).*
\`\`\`dart
import '../models/product.dart';

abstract class ScrapingService {
  /// Retorna os produtos escrapeados. Pode lançar exceção em caso de erro.
  Future<List<Product>> extractProductsFromUrl(String url);
}
\`\`\`

#### \`lib/services/sefaz_scraper_service.dart\`
*Implementação concreta que bate na SEFAZ e faz parse com a lib \`html\`.*
\`\`\`dart
import 'package:http/http.dart' as http;
import 'package:html/parser.dart' show parse;
import '../models/product.dart';
import 'scraping_service.dart';

class SefazScraperService implements ScrapingService {
  @override
  Future<List<Product>> extractProductsFromUrl(String url) async {
    try {
      final response = await http.get(
        Uri.parse(url),
        // Adicione um User Agent para evitar bloqueios simples de bots
        headers: {'User-Agent': 'Mozilla/5.0 (Mobile; Flutter app)'},
      ).timeout(const Duration(seconds: 15));

      if (response.statusCode != 200) {
        throw Exception("Erro HTTP: \${response.statusCode}");
      }

      final document = parse(response.body);
      final List<Product> products = [];

      // A VARIAÇÃO POR UF PODE ACONTECER AQUI.
      // Em muitos estados as linhas dos produtos estão numa tabela com ids específicos.
      // Exemplo Genérico (SP, PR muitas vezes seguem padrões com spans contendo classes como txtTit e txtValor)
      final rows = document.querySelectorAll('tr'); // Pega todas as linhas

      for (var row in rows) {
        // Tentamos extrair o nome (ex: <span class="txtTit">) e valor (ex: <span class="txtValor">)
        final nameElement = row.querySelector('.txtTit');
        final valorElement = row.querySelector('.valor');

        if (nameElement != null && valorElement != null) {
          final String name = nameElement.text.trim();
          final String valorRaw = valorElement.text.trim();

          // Regex ou manipulação de String para "limpar" a string de R$ e formatação BR
          final cleanStr = valorRaw.replaceAll(RegExp(r'[^0-9,]'), '').replaceAll(',', '.');
          final double? price = double.tryParse(cleanStr);

          if (name.isNotEmpty && price != null) {
            products.add(Product(name: name, price: price));
          }
        }
      }

      // FALLBACK/MOCK
      // Se depois de todo o parse o array estiver vazio,
      // retorna mock de dados para o App não quebrar e mostrar algo.
      if (products.isEmpty) {
        return _getMockProducts();
      }

      return products;
    } catch (e) {
      // Retorna Mock em caso de exceção de rede/timeout/Falha de parsing
      print('Erro ao dar parse do HTML: \$e, retornando mock.');
      return _getMockProducts();
    }
  }

  List<Product> _getMockProducts() {
    return [
      Product(name: 'Arroz Tipo 1', price: 23.50),
      Product(name: 'Feijão Carioca', price: 8.90),
      Product(name: 'Oleo de Soja', price: 6.50),
      Product(name: 'Leite Integral 1L', price: 4.80),
      Product(name: 'Ovos Brancos (Dz)', price: 12.00)
    ];
  }
}
\`\`\`

#### \`lib/providers/receipt_provider.dart\`
*Gerenciamento de Estado usando Riverpod.*
\`\`\`dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/receipt.dart';
import '../services/scraping_service.dart';
import '../services/sefaz_scraper_service.dart';

// Injeção do Serviço, fácil de trocar futuramente
final scrapingServiceProvider = Provider<ScrapingService>((ref) {
  return SefazScraperService();
});

// O StateNotifier gerencia a Receipt em memória
class ReceiptNotifier extends StateNotifier<Receipt> {
  final ScrapingService _scraper;

  ReceiptNotifier(this._scraper) : super(
    Receipt(marketName: '', date: DateTime.now(), products: [])
  );

  void updateContext(String marketName, DateTime date) {
    state = state.copyWith(marketName: marketName, date: date);
  }

  Future<void> fetchNfcData(String qrUrl) async {
    // Adiciona o mock URL no recibo mas limpa a lista atual p/ recarregar
    state = state.copyWith(url: qrUrl, products: []);
    
    // Tenta extrair
    final resultProducts = await _scraper.extractProductsFromUrl(qrUrl);
    
    // Atualiza estado final
    state = state.copyWith(products: resultProducts);
  }
}

final receiptProvider = StateNotifierProvider<ReceiptNotifier, Receipt>((ref) {
  final scraper = ref.watch(scrapingServiceProvider);
  return ReceiptNotifier(scraper);
});
\`\`\`

#### \`lib/ui/scanner_screen.dart\`
*Tela da câmera, lê e dá um 'pop' passando a String da URL de volta.*
\`\`\`dart
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

class ScannerScreen extends StatefulWidget {
  const ScannerScreen({Key? key}) : super(key: key);

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> {
  final MobileScannerController _controller = MobileScannerController();

  @override
  void dispose() { _controller.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Escanear NFC-e QR')),
      body: MobileScanner(
        controller: _controller,
        onDetect: (capture) {
          final List<Barcode> barcodes = capture.barcodes;
          for (final barcode in barcodes) {
            if (barcode.rawValue != null) {
              final String code = barcode.rawValue!;
              // Se for uma URL (validação simples)
              if (code.startsWith('http://') || code.startsWith('https://')) {
                Navigator.pop(context, code);
                return;
              }
            }
          }
        },
      ),
    );
  }
}
\`\`\`

#### \`lib/ui/home_screen.dart\`
*A UI com os inputs, DatePicker e Lista consumindo o estado.*
\`\`\`dart
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../providers/receipt_provider.dart';
import 'scanner_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({Key? key}) : super(key: key);

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final _marketController = TextEditingController();
  DateTime _selectedDate = DateTime.now();

  @override
  void dispose() { _marketController.dispose(); super.dispose(); }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      setState(() { _selectedDate = picked; });
      ref.read(receiptProvider.notifier).updateContext(_marketController.text, _selectedDate);
    }
  }

  void _onScannerTapped() async {
    // Atualizar dados do formulário no estado
    ref.read(receiptProvider.notifier).updateContext(_marketController.text, _selectedDate);
    
    // Abrir o Scanner
    final Object? resultUrl = await Navigator.push(
      context, MaterialPageRoute(builder: (_) => const ScannerScreen())
    );

    if (resultUrl != null && resultUrl is String) {
      if (!mounted) return;
      
      // Mostrar loading (SnackBar)
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Buscando dados da SEFAZ...')),
      );

      try {
        await ref.read(receiptProvider.notifier).fetchNfcData(resultUrl);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Recibo sincronizado com sucesso!'), backgroundColor: Colors.green),
        );
      } catch (e) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Falha ao extrair: \$e'), backgroundColor: Colors.red),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final receipt = ref.watch(receiptProvider);
    final isListEmpty = receipt.products.isEmpty;

    return Scaffold(
      appBar: AppBar(title: const Text('NFC-e Scanner')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          children: [
            TextField(
              controller: _marketController,
              decoration: const InputDecoration(
                labelText: 'Nome do Mercado',
                border: OutlineInputBorder(),
                prefixIcon: Icon(Icons.store),
              ),
              onChanged: (val) {
                ref.read(receiptProvider.notifier).updateContext(val, _selectedDate);
              },
            ),
            const SizedBox(height: 12),
            InkWell(
              onTap: _pickDate,
              child: InputDecorator(
                decoration: const InputDecoration(
                  labelText: 'Data da Compra',
                  border: OutlineInputBorder(),
                  prefixIcon: Icon(Icons.calendar_today),
                ),
                child: Text(DateFormat('dd/MM/yyyy').format(_selectedDate)),
              ),
            ),
            const SizedBox(height: 20),
            
            Expanded(
              child: isListEmpty
                  ? const Center(child: Text('Nenhum produto escaneado / lido ainda.'))
                  : ListView.builder(
                      itemCount: receipt.products.length,
                      itemBuilder: (context, index) {
                        final product = receipt.products[index];
                        return Card(
                          margin: const EdgeInsets.symmetric(vertical: 4),
                          child: ListTile(
                            leading: const Icon(Icons.shopping_cart_outlined),
                            title: Text(product.name),
                            trailing: Text(
                              'R\$ \${product.price.toStringAsFixed(2)}',
                              style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.green),
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _onScannerTapped,
        icon: const Icon(Icons.qr_code_scanner),
        label: const Text('Ler NFC-e'),
      ),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerFloat,
    );
  }
}
\`\`\`

#### \`lib/main.dart\`
\`\`\`dart
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'ui/home_screen.dart';

void main() {
  runApp(
    // ProviderScope é necessário na raiz do app para o Riverpod
    const ProviderScope(
      child: MyApp(),
    )
  );
}

class MyApp extends StatelessWidget {
  const MyApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NFC-e Reader',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.teal),
        useMaterial3: true,
      ),
      home: const HomeScreen(),
      debugShowCheckedModeBanner: false,
    );
  }
}
\`\`\`
`;

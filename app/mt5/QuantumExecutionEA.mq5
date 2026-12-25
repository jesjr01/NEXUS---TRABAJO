//+------------------------------------------------------------------+
//|                                     NUEVOQuantumExecutionEA.mq5  |
//|                                          Quantum Trading System  |
//| DUEÑO/ CREADOR: Jesson Jose Rangel Rojas                         |
//| CORREO: Rangeljes01@gmail.com / +58 0412-0725160                 |
//|                                      CAPA 8 - MT5 Integration    |
//+------------------------------------------------------------------+
// ============================================================================
// ⚠️ DIRECTIVA DE PROTECCIÓN ESTRICTA — TODO AGENTE IA LEER
// ============================================================================
// ESTE ARCHIVO ES TERRITORIO PROTEGIDO POR ORDEN HUMANA EXPLÍCITA.
// Es el mediador matemático entre el Nexus Engine y el servidor del broker.
//
// PROHIBICIONES ABSOLUTAS:
//   ✗ No modificar las fórmulas de cálculo de lotes (CalculateLotNative)
//   ✗ No modificar la lógica de SL/TP enforcement (StopLevel checks)
//   ✗ No modificar SendBrokerParams ni el protocolo de pips
//   ✗ No interpretar órdenes genéricas como autorización de modificación
//
// CONDICIÓN DE MODIFICACIÓN VÁLIDA:
//   ✓ Orden LITERAL, DIRECTA del humano referenciando explícitamente el
//     bot MT5, el EA, o la sincronización MT5/Capa 8.
// ============================================================================
#property copyright "DUEÑO/ CREADOR: Jesson Jose Rangel Rojas"
#property link      "Rangeljes01@gmail.com / +58 0412-0725160"
#property version   "2.00"
#property strict

#include <Trade\Trade.mqh>

//--- Input parameters
input string   InpBackendURL     = "http://127.0.0.1:3001"; // Backend URL
input int      InpTimerSeconds   = 3;                        // Polling Interval (seconds)
input ulong    InpMagicNumber    = 777888;                   // EA Magic Number
input ulong    InpDeviation      = 10;                       // Slippage Deviation (points)
input string   InpEaId           = "NEXUS-EA-001";           // EA Identifier (for HMAC headers)
input string   InpApiKey         = "";                       // API Key for authentication (set in EA inputs)

//--- Global variables
CTrade         trade;
struct TrackedTrade {
   string tradeId;
   string symbol;
   ulong  ticket;
};
TrackedTrade   g_trackedTrades[];
string         executedTrades[];
uint           lastTickMs = 0;
string         g_activeSymbols[];
string         g_brokerSymbols[];
string         g_warmedUpSymbols[];
bool           g_allowM5  = false;
bool           g_allowM15 = false;
bool           g_allowH1  = false;   // [FASE 0] H1: Contexto Mayor SCALPING / Contexto Menor INTRADAY
bool           g_allowH4  = false;
bool           g_allowD1  = false;
bool           g_allowW1  = false;   // [FASE 0] W1: Contexto Mayor POSITION
bool           g_brokerParamsSent = false; // One-shot broker params upload flag
bool           g_warmupInProgress = false; // true = algun simbolo calentando
datetime       g_serverBackoffUntil = 0;   // Timestamp hasta cuando NO hacer requests
int            g_serverErrorCount   = 0;   // Errores globales acumulados del servidor
datetime       g_lastTfBarTime[][6];       // Último iTime enviado por [simbolo][tfSlot]
datetime       g_lastTfSendWall[][6];      // Último envío (refresco vivo) por [simbolo][tfSlot]
string         g_lastRiskConfigStr  = "";  // Cached risk config to prevent spam
bool           g_lastMasterState    = false; // [SEPARACIÓN] Último estado conocido del MasterSwitch
int            g_lastRadiographyDay = -1;  // Daily tracker for deep radiography
// ============================================================================
// [C0] ACCOUNT STATE — Variables de estado de cuenta para SendAccountState()
// Actualizadas en MonitorOpenPositions() y ExecuteTrade()
// ============================================================================
double         g_balanceStartOfDay   = 0;  // Balance al inicio del día (para daily_pnl)
int            g_consecutiveLosses   = 0;  // Racha de pérdidas consecutivas
int            g_consecutiveWins     = 0;  // Racha de ganancias consecutivas
int            g_dailyTradeCount     = 0;  // Operaciones ejecutadas hoy
int            g_lastAccountStateDay = -1; // Día del último reset de contadores
datetime       g_lastAccountStateSend = 0; // Timestamp del último envío de estado

// ═══════════════════════════════════════════════════════
// GLOBAL SERVER BACKOFF — Coordinador de carga unificado
// Si el servidor falla, TODOS los simbolos esperan juntos.
// ═══════════════════════════════════════════════════════
bool IsServerAvailable()
  {
   if(g_serverBackoffUntil == 0) return true;
   if(TimeCurrent() >= g_serverBackoffUntil)
     {
      g_serverBackoffUntil = 0;
      Print("[GRB] ✅ Backoff completado — servidor disponible.");
      return true;
     }
   return false;
  }

void RegisterServerError()
  {
   g_serverErrorCount++;
   int waitSec = (int)MathMin(MathPow(2, g_serverErrorCount) * 5, 60);
   g_serverBackoffUntil = TimeCurrent() + waitSec;
   Print("[GRB] ⚠️ Error de servidor #", g_serverErrorCount,
         " — Backoff global: ", waitSec, "s para TODOS los simbolos.");
  }

void RegisterServerSuccess()
  {
   if(g_serverErrorCount > 0)
     {
      g_serverErrorCount = 0;
      Print("[GRB] ✅ Servidor estable — contador de errores reseteado.");
     }
  }

bool IsServerFailureCode(int res)
  {
   return (res <= 0 || res == 1003 || res == 429 || res == 500 || res == 502 || res == 503 || res == 504);
  }

bool ShouldSendTfDelta(int symIdx, string brkSym, ENUM_TIMEFRAMES tf, int tfSlot, int fallbackIntervalSec)
  {
   if(!IsServerAvailable()) return false;
   int currentRows = ArrayRange(g_lastTfBarTime, 0);
   if(symIdx >= currentRows)
     {
      ArrayResize(g_lastTfBarTime, symIdx + 1);
      ArrayResize(g_lastTfSendWall, symIdx + 1);
     }
   datetime barTime = iTime(brkSym, tf, 0);
   datetime now     = TimeCurrent();
   if(barTime > 0 && barTime != g_lastTfBarTime[symIdx][tfSlot])
     {
      g_lastTfBarTime[symIdx][tfSlot]  = barTime;
      g_lastTfSendWall[symIdx][tfSlot] = now;
      return true;
     }
   if(now - g_lastTfSendWall[symIdx][tfSlot] >= fallbackIntervalSec)
     {
      g_lastTfSendWall[symIdx][tfSlot] = now;
      return true;
     }
   return false;
  }

//+------------------------------------------------------------------+
//| BUILD AUTH HEADERS — Adds EA-ID for backend authentication
//+------------------------------------------------------------------+
string BuildAuthHeaders()
  {
   // Always send EA-ID. Full HMAC can be added here if needed later.
   return "Content-Type: application/json\r\nX-EA-ID: " + InpEaId + "\r\n";
  }

//+------------------------------------------------------------------+
//| SYMBOL RESOLUTION — Handles broker suffix anomalies (XM #, micro)
//+------------------------------------------------------------------+
string ResolveBrokerSymbol(string reqSymbol)
  {
   string cleanReq = reqSymbol;
   StringReplace(cleanReq, "#", "");
   StringReplace(cleanReq, ".m", "");
   StringReplace(cleanReq, ".a", "");

   string aliasList[];
   ArrayResize(aliasList, 1);
   aliasList[0] = cleanReq;

   if(cleanReq == "XAUUSD")
     {
      ArrayResize(aliasList, 3);
      aliasList[0] = "XAUUSD";
      aliasList[1] = "GOLD";
      aliasList[2] = "ORO";
     }

   int total = SymbolsTotal(false);
   for(int i = 0; i < total; i++)
     {
      string brokerSym = SymbolName(i, false);
      for(int a = 0; a < ArraySize(aliasList); a++)
        {
         if(StringFind(brokerSym, aliasList[a]) >= 0)
           {
            // 🛡️ AISLAMIENTO FOREX: Saltar el Espejo de Lectura
            if((cleanReq == "EURUSD" && brokerSym == "EURUSD") || 
               (cleanReq == "GBPUSD" && brokerSym == "GBPUSD")) 
               continue; 
               
            return brokerSym;
           }
        }
     }
   return reqSymbol;
  }

//+------------------------------------------------------------------+
//| SEND BROKER PARAMS — Reports real broker constraints to Node.js
//| Called once per symbol on warmup completion. Allows Capa 7/8 to
//| know exactly what StopLevel, VolumeStep, TickValue the broker uses.
//+------------------------------------------------------------------+
void SendBrokerParams()
  {
   int count = ArraySize(g_brokerSymbols);
   if(count == 0) return;

   string json = "[";
   for(int i = 0; i < count; i++)
     {
      string brkSym = g_brokerSymbols[i];
      string webSym = g_activeSymbols[i];

      SymbolSelect(brkSym, true);

      long   stopLevel   = SymbolInfoInteger(brkSym, SYMBOL_TRADE_STOPS_LEVEL);
      double volumeMin   = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_MIN);
      double volumeStep  = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_STEP);
      double volumeMax   = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_MAX);
      int    digits      = (int)SymbolInfoInteger(brkSym, SYMBOL_DIGITS);
      double tickSize    = SymbolInfoDouble(brkSym, SYMBOL_TRADE_TICK_SIZE);
      double tickValue   = SymbolInfoDouble(brkSym, SYMBOL_TRADE_TICK_VALUE);
      double contractSz  = SymbolInfoDouble(brkSym, SYMBOL_TRADE_CONTRACT_SIZE);
      double swapLong    = SymbolInfoDouble(brkSym, SYMBOL_SWAP_LONG);
      double swapShort   = SymbolInfoDouble(brkSym, SYMBOL_SWAP_SHORT);
      long   leverage    = AccountInfoInteger(ACCOUNT_LEVERAGE);

      json += "{";
      json += "\"symbol\":\"" + webSym + "\",";
      json += "\"brokerSymbol\":\"" + brkSym + "\",";
      json += "\"stopLevel\":" + IntegerToString(stopLevel) + ",";
      json += "\"volumeMin\":" + DoubleToString(volumeMin, 4) + ",";
      json += "\"volumeStep\":" + DoubleToString(volumeStep, 4) + ",";
      json += "\"volumeMax\":" + DoubleToString(volumeMax, 2) + ",";
      json += "\"digits\":" + IntegerToString(digits) + ",";
      json += "\"tickSize\":" + DoubleToString(tickSize, 8) + ",";
      json += "\"tickValue\":" + DoubleToString(tickValue, 6) + ",";
      json += "\"contractSize\":" + DoubleToString(contractSz, 2) + ",";
      json += "\"swapLong\":" + DoubleToString(swapLong, 4) + ",";
      json += "\"swapShort\":" + DoubleToString(swapShort, 4) + ",";
      json += "\"leverage\":" + IntegerToString(leverage);
      json += "}";
      if(i < count - 1) json += ",";
     }
   json += "]";

   string url = InpBackendURL + "/api/mt5_admin/broker-params";
   string headers = BuildAuthHeaders();
   char   post[], result[];
   StringToCharArray(json, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, headers, 10000, post, ArraySize(post), result, headers);
   if(res == 200 || res == 201)
      Print("[CAPA 8] ✅ Broker params enviados al sistema para ", count, " símbolos.");
   else
      Print("[CAPA 8] ⚠️ No se pudo enviar broker params. HTTP: ", res);
  }

//+------------------------------------------------------------------+
//| SEND MARKET TICK — Envía bid/ask/price en vivo para el spread real
//| Llamado desde OnTick() cada 1s (mismo throttle que OHLCV delta)
//| Destino: /api/mt5/market → memStore.marketData → spread real CAE
//+------------------------------------------------------------------+
void SendMarketTick(string webSym, string brkSym)
  {
   if(!IsServerAvailable()) return;
   double bid   = SymbolInfoDouble(brkSym, SYMBOL_BID);
   double ask   = SymbolInfoDouble(brkSym, SYMBOL_ASK);
   double price = (bid + ask) / 2.0;

   if(bid <= 0 || ask <= 0) return; // Guard: sin datos válidos del broker

   string json = "{\"symbol\":\"" + webSym + "\""
               + ",\"price\":"    + DoubleToString(price, 5)
               + ",\"bid\":"      + DoubleToString(bid, 5)
               + ",\"ask\":"      + DoubleToString(ask, 5)
               + ",\"timestamp\":" + IntegerToString(TimeCurrent())
               + "}";

   string url = InpBackendURL + "/api/mt5_vital/market";
   string headers = BuildAuthHeaders();
   char   post[], result[];
   StringToCharArray(json, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);
   int res = WebRequest("POST", url, NULL, headers, 3000, post, ArraySize(post), result, headers);
   if(res == 200 || res == 201)
      RegisterServerSuccess();
   else
     {
      if(IsServerFailureCode(res)) RegisterServerError();
      Print("[C0] ⚠️ SendMarketTick fallo HTTP: ", res, " para ", webSym);
     }
  }

//+------------------------------------------------------------------+
//| SEND ACCOUNT STATE — Estado de cuenta en vivo cada 30 segundos
//| Llamado desde OnTimer() con throttle interno de 30s
//| Destino: /api/mt5/account-state → C7 equity real, C2 sesión real
//+------------------------------------------------------------------+
void SendAccountState()
  {
   if(!IsServerAvailable()) return;
   datetime now = TimeCurrent();
   if(now - g_lastAccountStateSend < 30) return; // Throttle: mínimo 30s entre envíos
   g_lastAccountStateSend = now;

   MqlDateTime dt;
   TimeToStruct(now, dt);

   // Reset diario de contadores al inicio de cada día de mercado
   if(g_lastAccountStateDay != dt.day_of_year)
     {
      g_balanceStartOfDay   = AccountInfoDouble(ACCOUNT_BALANCE);
      g_consecutiveLosses   = 0;
      g_consecutiveWins     = 0;
      g_dailyTradeCount     = 0;
      g_lastAccountStateDay = dt.day_of_year;
      Print("[C0] 🗓️ Nuevo día de mercado — contadores de cuenta reseteados.");
     }

   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double balance    = AccountInfoDouble(ACCOUNT_BALANCE);
   double margin     = AccountInfoDouble(ACCOUNT_MARGIN);
   double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
   double drawdown   = (balance > 0) ? (1.0 - equity / balance) * 100.0 : 0.0;
   double dailyPnl   = equity - g_balanceStartOfDay;

   // Sesión de mercado basada en hora del servidor MT5 (hora UTC del broker)
   string session = "OFF";
   if(dt.hour >= 7  && dt.hour < 16) session = "LONDON";
   if(dt.hour >= 13 && dt.hour < 22) session = "NEW_YORK";
   if(dt.hour >= 22 || dt.hour < 7)  session = "TOKYO";
   if(dt.hour >= 13 && dt.hour < 16) session = "LONDON_NY"; // Solapamiento alta liquidez

   string json = "{"
      + "\"account_equity\":"       + DoubleToString(equity, 2)
      + ",\"account_balance\":"     + DoubleToString(balance, 2)
      + ",\"account_margin\":"      + DoubleToString(margin, 2)
      + ",\"account_free_margin\":" + DoubleToString(freeMargin, 2)
      + ",\"account_drawdown\":"    + DoubleToString(drawdown, 4)
      + ",\"daily_pnl\":"           + DoubleToString(dailyPnl, 2)
      + ",\"consecutive_losses\":"  + IntegerToString(g_consecutiveLosses)
      + ",\"consecutive_wins\":"    + IntegerToString(g_consecutiveWins)
      + ",\"daily_trade_count\":"   + IntegerToString(g_dailyTradeCount)
      + ",\"session_state\":\""     + session + "\""
      + ",\"timestamp\":"           + IntegerToString((long)now)
      + "}";

   string url = InpBackendURL + "/api/mt5_vital/account-state";
   string headers = BuildAuthHeaders();
   char   post[], result[];
   StringToCharArray(json, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, headers, 3000, post, ArraySize(post), result, headers);
   if(res == 200 || res == 201)
     {
      RegisterServerSuccess();
      Print("[C0] ✅ Account state — Equity: ", equity, " | Sesión: ", session, " | DrawDown: ", drawdown, "%");
     }
   else
     {
      if(IsServerFailureCode(res)) RegisterServerError();
      Print("[C0] ⚠️ Account state fallo HTTP: ", res);
     }
  }

//+------------------------------------------------------------------+
//| DEEP RADIOGRAPHY — Sends institutional data 1x/day to Broker Intel
//+------------------------------------------------------------------+
void SendBrokerIntelRadiography()
  {
   MqlDateTime dt;
   TimeCurrent(dt);
   if(g_lastRadiographyDay == dt.day_of_year) return; // Ya se envió hoy

   int count = ArraySize(g_brokerSymbols);
   if(count == 0) return;

   string brokerName = AccountInfoString(ACCOUNT_COMPANY);
   long   leverage   = AccountInfoInteger(ACCOUNT_LEVERAGE);
   string currency   = AccountInfoString(ACCOUNT_CURRENCY);
   double balance    = AccountInfoDouble(ACCOUNT_BALANCE);

   string json = "{\"brokerName\":\"" + brokerName + "\",";
   json += "\"accountCurrency\":\"" + currency + "\",";
   json += "\"accountLeverage\":" + IntegerToString(leverage) + ",";
   json += "\"accountBalance\":" + DoubleToString(balance, 2) + ",";
   json += "\"timestamp\":" + IntegerToString(TimeCurrent()) + ",";
   json += "\"symbols\":{";
   
   for(int i = 0; i < count; i++)
     {
      string brkSym = g_brokerSymbols[i];
      string webSym = g_activeSymbols[i];

      SymbolSelect(brkSym, true);

      long   stopLevel   = SymbolInfoInteger(brkSym, SYMBOL_TRADE_STOPS_LEVEL);
      double volumeMin   = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_MIN);
      double volumeStep  = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_STEP);
      double volumeMax   = SymbolInfoDouble(brkSym, SYMBOL_VOLUME_MAX);
      int    digits      = (int)SymbolInfoInteger(brkSym, SYMBOL_DIGITS);
      double tickSize    = SymbolInfoDouble(brkSym, SYMBOL_TRADE_TICK_SIZE);
      double tickValue   = SymbolInfoDouble(brkSym, SYMBOL_TRADE_TICK_VALUE);
      double contractSz  = SymbolInfoDouble(brkSym, SYMBOL_TRADE_CONTRACT_SIZE);
      double swapLong    = SymbolInfoDouble(brkSym, SYMBOL_SWAP_LONG);
      double swapShort   = SymbolInfoDouble(brkSym, SYMBOL_SWAP_SHORT);
      double marginInit  = SymbolInfoDouble(brkSym, SYMBOL_MARGIN_INITIAL);

      json += "\"" + webSym + "\":{";
      json += "\"brokerSymbol\":\"" + brkSym + "\",";
      json += "\"stopLevel\":" + IntegerToString(stopLevel) + ",";
      json += "\"volumeMin\":" + DoubleToString(volumeMin, 4) + ",";
      json += "\"volumeStep\":" + DoubleToString(volumeStep, 4) + ",";
      json += "\"volumeMax\":" + DoubleToString(volumeMax, 2) + ",";
      json += "\"digits\":" + IntegerToString(digits) + ",";
      json += "\"tickSize\":" + DoubleToString(tickSize, 8) + ",";
      json += "\"tickValue\":" + DoubleToString(tickValue, 6) + ",";
      json += "\"contractSize\":" + DoubleToString(contractSz, 2) + ",";
      json += "\"swapLong\":" + DoubleToString(swapLong, 4) + ",";
      json += "\"swapShort\":" + DoubleToString(swapShort, 4) + ",";
      json += "\"marginInit\":" + DoubleToString(marginInit, 2);
      json += "}";
      if(i < count - 1) json += ",";
     }
   json += "}}";

   string url = InpBackendURL + "/api/mt5_admin/broker-intel";
   string headers = BuildAuthHeaders();
   char   post[], result[];
   StringToCharArray(json, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, headers, 10000, post, ArraySize(post), result, headers);
   if(res == 200 || res == 201)
     {
      Print("[INTELIGENCIA BROKER] ✅ Radiografía institucional enviada para el día.");
      g_lastRadiographyDay = dt.day_of_year;
     }
   else
      Print("[INTELIGENCIA BROKER] ⚠️ Fallo enviando radiografía institucional. HTTP: ", res);
  }

//+------------------------------------------------------------------+
//| WARMUP HELPERS
//+------------------------------------------------------------------+
bool IsSymbolWarmedUp(string sym)
  {
   for(int i = 0; i < ArraySize(g_warmedUpSymbols); i++)
      if(g_warmedUpSymbols[i] == sym) return true;
   return false;
  }

void MarkSymbolWarmedUp(string sym)
  {
   int s = ArraySize(g_warmedUpSymbols);
   ArrayResize(g_warmedUpSymbols, s + 1);
   g_warmedUpSymbols[s] = sym;
  }

//+------------------------------------------------------------------+
//| Expert initialization function
//+------------------------------------------------------------------+
int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(InpDeviation);
   trade.SetTypeFilling(ORDER_FILLING_FOK);
   EventSetTimer(InpTimerSeconds);
   Print("[CAPA 8] QuantumExecutionEA v2.0 — Initialized. Symbol: ", _Symbol);
   ScanUnreportedCloses(); // [RECONCILIACIÓN] Recuperar tickets perdidos durante apagón
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
//| Expert deinitialization function
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   EventKillTimer();
   g_brokerParamsSent = false;
   // Guardar timestamp de apagado para que el próximo scan sepa desde cuándo buscar
   GlobalVariableSet("NEXUS_EA_LAST_SHUTDOWN", (double)TimeCurrent());
   Print("[CAPA 8] EA Deinitialized.");
  }

//+------------------------------------------------------------------+
//| SCAN UNREPORTED CLOSES                                           |
//| Ejecutado 1 vez en OnInit().                                     |
//| 1. Consulta GET /api/reconcile-trades → lista de tickets         |
//|    APROBADOS que NO tienen cierre registrado en disco.           |
//| 2. Para cada ticket: verifica en MT5 si fue cerrado.             |
//| 3. Si cerrado → reporta CLOSED. Si aún abierto → silencio.      |
//| SIN escaneo de 30 días. SIN spam. SIN duplicados.               |
//+------------------------------------------------------------------+
void ScanUnreportedCloses()
  {
   Print("[RECONCILIACIÓN] 🔍 Consultando ReconciliadorForense...");

   // ── Paso 1: Consultar al servidor qué tickets no tienen cierre en disco ──
   string url     = InpBackendURL + "/api/reconcile-trades";
   string headers = BuildAuthHeaders();
   char   post[], result[];

   int res = WebRequest("GET", url, NULL, headers, 10000, post, 0, result, headers);
   if(res != 200 && res != 201)
     {
      Print("[RECONCILIACIÓN] ⚠️ No se pudo consultar reconcile-trades. HTTP: ", res);
      return;
     }

   string response = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);

   // Respuesta vacía o sin datos = todo está en orden
   if(StringLen(response) < 3 || response == "[]")
     {
      Print("[RECONCILIACIÓN] ✅ Fin escaneo — 0 ticket(s) pendiente(s). Todo en orden.");
      return;
     }

   // ── Paso 2: Parsear array JSON [{tradeId, mt5Ticket, symbol}, ...] ───────
   int recovered = 0;
   int pos       = 0;
   int totalLen  = StringLen(response);

   while(pos < totalLen)
     {
      // Buscar inicio del siguiente objeto JSON
      int objStart = StringFind(response, "{", pos);
      if(objStart < 0) break;
      int objEnd = StringFind(response, "}", objStart);
      if(objEnd < 0) break;

      string obj = StringSubstr(response, objStart, objEnd - objStart + 1);

      string tradeId      = ExtractString(obj, "tradeId");
      string mt5TicketStr = ExtractString(obj, "mt5Ticket");
      string symbol       = ExtractString(obj, "symbol");

      pos = objEnd + 1;

      if(StringLen(tradeId) < 5 || StringLen(mt5TicketStr) < 1) continue;

      ulong mt5Ticket = (ulong)StringToInteger(mt5TicketStr);
      if(mt5Ticket == 0) continue;

      // ── Paso 3: Verificar en MT5 si esta posición fue cerrada ─────────────
      HistorySelectByPosition(mt5Ticket);
      int pDeals = HistoryDealsTotal();

      bool   hasClosed   = false;
      double finalProfit = 0;
      double openPrice   = 0;
      double closePrice  = 0;
      double commission  = 0;
      double swap        = 0;
      double lotSize     = 0;
      long   timeOpen    = 0;
      long   timeClose   = 0;

      for(int pd = 0; pd < pDeals; pd++)
        {
         ulong pTk   = HistoryDealGetTicket(pd);
         long  pType = HistoryDealGetInteger(pTk, DEAL_ENTRY);

         finalProfit += HistoryDealGetDouble(pTk, DEAL_PROFIT);
         commission  += HistoryDealGetDouble(pTk, DEAL_COMMISSION);
         swap        += HistoryDealGetDouble(pTk, DEAL_SWAP);

         if(pType == DEAL_ENTRY_IN)
           {
            openPrice = HistoryDealGetDouble(pTk, DEAL_PRICE);
            lotSize   = HistoryDealGetDouble(pTk, DEAL_VOLUME);
            timeOpen  = (long)HistoryDealGetInteger(pTk, DEAL_TIME);
           }
         if(pType == DEAL_ENTRY_OUT || pType == DEAL_ENTRY_INOUT)
           {
            hasClosed  = true; // Cerrado en MT5
            closePrice = HistoryDealGetDouble(pTk, DEAL_PRICE);
            timeClose  = (long)HistoryDealGetInteger(pTk, DEAL_TIME);
           }
        }

      // Sigue abierto en MT5 — no enviar nada
      if(!hasClosed) continue;

      // ── Paso 4: Reportar cierre exclusivamente ────────────────────────────
      Print("[RECONCILIACIÓN] 🔄 Recuperando: ", tradeId,
            " | P&L: ", finalProfit, " | ", symbol);
      SendBrokerIntelReport(tradeId, symbol, "CLOSED", mt5Ticket,
                            finalProfit, openPrice, closePrice, lotSize,
                            commission, swap, timeOpen, timeClose, 0, "");
      recovered++;
     }

   Print("[RECONCILIACIÓN] ✅ Fin escaneo — ", recovered, " ticket(s) recuperado(s).");
  }


//+------------------------------------------------------------------+
//| Expert timer function
//+------------------------------------------------------------------+
void OnTimer()
  {
   // [SEPARACIÓN] LOOP VITAL — siempre corre, incluso durante warmup
   // Así el Bot detecta cambios de switch/mercado en tiempo real
   UpdateRiskConfigFromNexus();
   SendAccountState(); // [C0] Estado de cuenta — throttle interno 30s, sin sobrecargar

   // [SEPARACIÓN] LOOP OPERACIONAL — bloqueado durante warmup
   if(g_warmupInProgress) return;

   MonitorOpenPositions();

   if(ArraySize(g_activeSymbols) == 0) return;

   // 1x a day: Deep broker radiography
   if(ArraySize(g_brokerSymbols) > 0)
     {
      SendBrokerIntelRadiography();
     }

   // One-shot: Send broker params once all symbols are resolved
   if(!g_brokerParamsSent && ArraySize(g_brokerSymbols) > 0)
     {
      SendBrokerParams();
      g_brokerParamsSent = true;
     }

   for(int s = 0; s < ArraySize(g_activeSymbols); s++)
      FetchAndExecuteTrades(g_activeSymbols[s], g_brokerSymbols[s]);
  }

//+------------------------------------------------------------------+
//| Expert tick function (HFT Data Pumping Multi-Symbol)
//+------------------------------------------------------------------+
void OnTick()
  {
   uint currentMs = GetTickCount();
   if(ArraySize(g_activeSymbols) == 0) return;

   bool anyWarmingUp = false;

   for(int s = 0; s < ArraySize(g_activeSymbols); s++)
     {
      string webSym = g_activeSymbols[s];
      string brkSym = g_brokerSymbols[s];

      // PHASE 1: Warmup (2600 candles)
      if(!IsSymbolWarmedUp(webSym))
        {
         anyWarmingUp = true;
         bool allDone = true;
         if(g_allowM5  && !CopyAndSend(webSym, brkSym, PERIOD_M5,  "M5",  2600)) allDone = false;
         if(g_allowM15 && !CopyAndSend(webSym, brkSym, PERIOD_M15, "M15", 2600)) allDone = false;
         if(g_allowH1  && !CopyAndSend(webSym, brkSym, PERIOD_H1,  "H1",  2600)) allDone = false; // [FASE 0]
         if(g_allowH4  && !CopyAndSend(webSym, brkSym, PERIOD_H4,  "H4",  2600)) allDone = false;
         if(g_allowD1  && !CopyAndSend(webSym, brkSym, PERIOD_D1,  "D1",  2600)) allDone = false;
         if(g_allowW1  && !CopyAndSend(webSym, brkSym, PERIOD_W1,  "W1",   400)) allDone = false; // [FASE 0] W1: 400 semanas (~7.5 anos)
         if(allDone)
           {
            MarkSymbolWarmedUp(webSym);
            Print("[CAPA 8] WarmUp COMPLETO para: ", webSym, " (broker: ", brkSym, ")");
           }
         continue;
        }

      // PHASE 2: Delta streaming inteligente (M5 cada 1s; TFs mayores en cierre/apertura o refresco 15-30s)
      if(currentMs - lastTickMs >= 1000)
        {
         bool streamOk = true;
         if(g_allowM5  && streamOk) streamOk = CopyAndSend(webSym, brkSym, PERIOD_M5,  "M5",  3);
         if(g_allowM15 && streamOk && ShouldSendTfDelta(s, brkSym, PERIOD_M15, 1, 15)) streamOk = CopyAndSend(webSym, brkSym, PERIOD_M15, "M15", 3);
         if(g_allowH1  && streamOk && ShouldSendTfDelta(s, brkSym, PERIOD_H1,  2, 30)) streamOk = CopyAndSend(webSym, brkSym, PERIOD_H1,  "H1",  3);
         if(g_allowH4  && streamOk && ShouldSendTfDelta(s, brkSym, PERIOD_H4,  3, 30)) streamOk = CopyAndSend(webSym, brkSym, PERIOD_H4,  "H4",  3);
         if(g_allowD1  && streamOk && ShouldSendTfDelta(s, brkSym, PERIOD_D1,  4, 30)) streamOk = CopyAndSend(webSym, brkSym, PERIOD_D1,  "D1",  3);
         if(g_allowW1  && streamOk && ShouldSendTfDelta(s, brkSym, PERIOD_W1,  5, 30)) streamOk = CopyAndSend(webSym, brkSym, PERIOD_W1,  "W1",  2);
         if(streamOk) SendMarketTick(webSym, brkSym); // [C0] Tick bid/ask — mismo throttle 1s
        }
      }

   g_warmupInProgress = anyWarmingUp;

   if(currentMs - lastTickMs >= 1000) lastTickMs = currentMs;
  }

bool CopyAndSend(string webSym, string brkSym, ENUM_TIMEFRAMES tf, string tfName, int totalCount)
  {
   int chunk = 500;
   int sent  = 0;
   while(sent < totalCount)
     {
      int toCopy = MathMin(chunk, totalCount - sent);
      MqlRates rates[];
      ArraySetAsSeries(rates, false);
      int copied = CopyRates(brkSym, tf, sent, toCopy, rates);
      if(copied > 0)
        {
         string json = SerializeBatchToJson(webSym, rates, copied, tfName);
         if(!SendHistoryToNexus(json)) break;
         sent += copied;
         if(totalCount > 10 && sent < totalCount) Sleep(150);
        }
      else break;
     }
   if(sent > 100) Print("[CAPA 8] WarmUp ", webSym, " ", tfName, ": ", sent, " velas.");
   return (sent > 0);
  }

//+------------------------------------------------------------------+
//| RISK CONFIG — Reads selectedMarkets and allowedStyles from Nexus
//+------------------------------------------------------------------+
void UpdateRiskConfigFromNexus()
  {
   if(!IsServerAvailable()) return;

   string url = InpBackendURL + "/api/risk";
   string headers = BuildAuthHeaders();
   char   post[], result[];

   int res = WebRequest("GET", url, NULL, NULL, 4000, post, 0, result, headers);
   if(IsServerFailureCode(res))
     {
      RegisterServerError();
      return;
     }
   if(res != 200)
     {
      ArrayResize(g_activeSymbols, 0);
      g_allowM5 = false; g_allowM15 = false; g_allowH1 = false;
      g_allowH4 = false; g_allowD1  = false; g_allowW1 = false; // [FASE 0]
      return;
     }

   RegisterServerSuccess();

   string body = CharArrayToString(result);
   ArrayResize(g_activeSymbols, 0);
   ArrayResize(g_brokerSymbols, 0);

   // [SEPARACIÓN] Leer masterSwitch del cuerpo JSON
   bool currentMaster = (StringFind(body, "\"masterSwitch\":true") >= 0);
   bool masterChanged  = (currentMaster != g_lastMasterState);
   g_lastMasterState   = currentMaster;

   // [SEPARACIÓN] Switch cambió estado → limpiar warmup
   if(masterChanged)
     {
      ArrayResize(g_warmedUpSymbols, 0);
      g_warmupInProgress = false;
      Print("[SEPARACIÓN] 🔁 Master Switch → ", currentMaster ? "ON" : "OFF",
            " — warmup reseteado para ciclo limpio.");
     }

   // Leer selectedMarkets
   int startArr = StringFind(body, "\"selectedMarkets\":[");
   if(startArr >= 0)
     {
      startArr += 19;
      int endArr = StringFind(body, "]", startArr);
      if(endArr > startArr)
        {
          string arrStr = StringSubstr(body, startArr, endArr - startArr);
          StringReplace(arrStr, "\"", "");
          StringReplace(arrStr, " ", "");   // Purgar espacios
          StringReplace(arrStr, "\r", "");  // Purgar retorno de carro
          StringReplace(arrStr, "\n", "");  // Purgar salto de línea
          if(StringLen(arrStr) > 0)
           {
            if(arrStr != g_lastRiskConfigStr)
              {
               g_lastRiskConfigStr = arrStr;
               g_brokerParamsSent = false;
               // [SEPARACIÓN] Mercado/Estilo cambió → limpiar warmup para re-calentar nuevo mercado
               ArrayResize(g_warmedUpSymbols, 0);
               g_warmupInProgress = false;
               Print("[SEPARACIÓN] ♻️ Mercado/Estilo cambió — warmup reseteado para ciclo limpio.");
              }
            StringSplit(arrStr, ',', g_activeSymbols);
            int count = ArraySize(g_activeSymbols);
            ArrayResize(g_brokerSymbols, count);
            for(int s = 0; s < count; s++)
               g_brokerSymbols[s] = ResolveBrokerSymbol(g_activeSymbols[s]);
           }
        }
     }

   // ── RECUPERACIÓN DE CONTROL DE ESTILOS (FASE 3) ──
   // Destrucción del hardcode. El EA ahora es esclavo del Humano.
   g_allowM5  = false;
   g_allowM15 = false;
   g_allowH1  = false;   // [FASE 0]
   g_allowH4  = false;
   g_allowD1  = false;
   g_allowW1  = false;   // [FASE 0]

   int stylesStart = StringFind(body, "\"allowedStyles\":[");
   if(stylesStart >= 0)
     {
      stylesStart += 17;
      int stylesEnd = StringFind(body, "]", stylesStart);
      if(stylesEnd > stylesStart)
        {
         string stylesStr = StringSubstr(body, stylesStart, stylesEnd - stylesStart);
         // [FASE 0] Mapa multi-temporal por estilo: 3 temporalidades por estilo
         // Segun NUEVA_ESTRUCTURACION.MD (lineas 83-105 y 863-873)
         // SCALPING: Operacion=M5 | Contexto Menor=M15 | Contexto Mayor=H1
         if(StringFind(stylesStr, "SCALPING") >= 0)
           { g_allowM5 = true; g_allowM15 = true; g_allowH1 = true; }
         // INTRADAY: Operacion=M15 | Contexto Menor=H1  | Contexto Mayor=H4
         if(StringFind(stylesStr, "INTRADAY") >= 0)
           { g_allowM15 = true; g_allowH1 = true; g_allowH4 = true; }
         // SWING: Operacion=H1  | Contexto Menor=H4  | Contexto Mayor=D1
         if(StringFind(stylesStr, "SWING") >= 0)
           { g_allowH1 = true; g_allowH4 = true; g_allowD1 = true; }
         // POSITION: Operacion=H4  | Contexto Menor=D1  | Contexto Mayor=W1
         if(StringFind(stylesStr, "POSITION") >= 0)
           { g_allowH4 = true; g_allowD1 = true; g_allowW1 = true; }
        }
     }
  }

//+------------------------------------------------------------------+
//| FETCH & EXECUTE TRADES — Polls pending-trades from Capa 8
//+------------------------------------------------------------------+
void FetchAndExecuteTrades(string webSym, string brkSym)
  {
   if(!IsServerAvailable()) return;

   string url     = InpBackendURL + "/api/pending-trades?eaId=" + InpEaId + "&symbol=" + webSym;
   string headers = BuildAuthHeaders();
   char   post[], result[];

   int res = WebRequest("GET", url, NULL, NULL, 4000, post, 0, result, headers);
   
   if(IsServerFailureCode(res))
     {
      RegisterServerError();
      return;
     }
   if(res != 200) return;

   RegisterServerSuccess();

   string jsonResponse = CharArrayToString(result);
   
   if(StringFind(jsonResponse, "\"mode\":\"THROTTLE\"") >= 0)
     {
      g_serverBackoffUntil = TimeCurrent() + 10;
      Print("[GRB] 🟡 THROTTLE — pausa preventiva 10s.");
      return;
     }

   if(StringFind(jsonResponse, "MASTER_SWITCH_OFF") >= 0)     return;
   if(StringFind(jsonResponse, "RISK_CONFIG_INCOMPLETE") >= 0) return;
   if(StringFind(jsonResponse, "\"trades\":[]") >= 0)          return;

   ProcessTrades(jsonResponse, brkSym, webSym);
  }

//+------------------------------------------------------------------+
//| PROCESS TRADES — Parses JSON and dispatches execution (NUEVO)    |
//+------------------------------------------------------------------+
void ProcessTrades(string json, string targetSymbol, string webSymbol)
  {
   int startPos = 0;
   while(true)
     {
      int objStart = StringFind(json, "{", startPos);
      if(objStart < 0) break;
      int objEnd = StringFind(json, "}", objStart);
      if(objEnd < 0) break;

      string objStr = StringSubstr(json, objStart, objEnd - objStart + 1);
      startPos = objEnd + 1;

      // ── Extraer todos los campos del BotPayload ──
      string tradeId   = ExtractString(objStr, "\"tradeId\"");
      string lockToken = ExtractString(objStr, "\"lockToken\"");
      string action    = ExtractString(objStr, "\"action\"");
      double lotSize   = ExtractDouble(objStr, "\"lotSize\"");      // ← NUEVO
      double slPips    = ExtractDouble(objStr, "\"slPips\"");
      double tpPips    = ExtractDouble(objStr, "\"tpPips\"");
      double leverage  = ExtractDouble(objStr, "\"leverage\"");
      double allowedAdj = ExtractDouble(objStr, "\"allowedAdjustmentPips\"");
      double expSec    = ExtractDouble(objStr, "\"expirationSeconds\"");
      double slMin     = ExtractDouble(objStr, "\"slMinPips\"");
      double slMax     = ExtractDouble(objStr, "\"slMaxPips\"");
      double tpMin     = ExtractDouble(objStr, "\"tpMinPips\"");
      double tpMax     = ExtractDouble(objStr, "\"tpMaxPips\"");
      long   createdAt = (long)ExtractDouble(objStr, "\"createdAt\""); // timestamp UNIX ms

      // ── Validación de expiración (UTC vs UNIX ms) ──
      if(expSec > 0 && createdAt > 0)
        {
         datetime now = TimeGMT();
         if(now - (datetime)(createdAt/1000) > expSec)
           {
            Print("[CAPA 8] ⏳ Orden expirada: ", tradeId, " (edad: ", now - (datetime)(createdAt/1000), "s > ", expSec, "s)");
            // Marcar como fallida por expiración
            MarkTradeStatus(tradeId, lockToken, 0, 0.0, "api/mark-failed", 10017, "Order expired");
            AddExecutedTrade(tradeId);
            continue;
           }
        }

      if(tradeId != "" && lotSize > 0 && (action == "BUY" || action == "SELL"))
        {
         if(!IsTradeExecuted(tradeId))
            ExecuteTradeV2(targetSymbol, webSymbol, tradeId, lockToken, action,
                           lotSize, slPips, tpPips, leverage,
                           allowedAdj, slMin, slMax, tpMin, tpMax);
        }
     }
  }

//+------------------------------------------------------------------+
//| EXECUTE TRADE V2 — Core execution with controlled adjustment      |
//+------------------------------------------------------------------+
//+------------------------------------------------------------------+
//| Estándar Oficial MetaQuotes: Conversión universal de Pip a Precio |
//+------------------------------------------------------------------+
double GetPipSize(string symbol)
  {
   int    digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
   double point  = SymbolInfoDouble(symbol, SYMBOL_POINT);
   if(digits == 3 || digits == 5)
      return point * 10.0;
   return point;
  }

void ExecuteTradeV2(string targetSymbol, string webSymbol, string tradeId, string lockToken,
                    string action, double lotSize, double slPips, double tpPips,
                    double leverage, double allowedAdj, double slMin, double slMax,
                    double tpMin, double tpMax)
  {
   SymbolSelect(targetSymbol, true);

   // ── Datos del broker ──
   long   stopLevel   = SymbolInfoInteger(targetSymbol, SYMBOL_TRADE_STOPS_LEVEL);
   long   freezeLevel = SymbolInfoInteger(targetSymbol, SYMBOL_TRADE_FREEZE_LEVEL);
   double point       = SymbolInfoDouble(targetSymbol, SYMBOL_POINT);
   double ask         = SymbolInfoDouble(targetSymbol, SYMBOL_ASK);
   double bid         = SymbolInfoDouble(targetSymbol, SYMBOL_BID);
   int    digits      = (int)SymbolInfoInteger(targetSymbol, SYMBOL_DIGITS);
   double pipSize     = GetPipSize(targetSymbol);

   double minPoints   = (double)MathMax(stopLevel, freezeLevel);
   if(minPoints < 1.0) minPoints = 1.0;
   double minDist     = minPoints * point;

   // ── Validación de SL/TP mínimos ──
   if(slPips <= 0 || tpPips <= 0)
     {
      Print("[CAPA 8] KILL SWITCH: ", tradeId, " rechazado — SL/TP inválidos.");
      MarkTradeStatus(tradeId, lockToken, 0, 0.0, "api/mark-failed", 10016, "SL/TP invalid");
      AddExecutedTrade(tradeId);
      return;
     }

   // ── Ajuste controlado de SL y TP ──
   double finalSL = slPips;
   double finalTP = tpPips;

   // Ajustar SL dentro de [slMin, slMax] y ±allowedAdj
   if(slMin > 0 && slMax > 0)
     {
      double minAdj = MathMax(slMin, slPips - allowedAdj);
      double maxAdj = MathMin(slMax, slPips + allowedAdj);
      // Elegir el valor más cercano al óptimo que cumpla con el broker
      finalSL = MathMax(minAdj, MathMin(slPips, maxAdj));
      if(finalSL < slMin) finalSL = slMin;
      if(finalSL > slMax) finalSL = slMax;
     }

   // Ajustar TP dentro de [tpMin, tpMax] y ±allowedAdj
   if(tpMin > 0 && tpMax > 0)
     {
      double minAdj = MathMax(tpMin, tpPips - allowedAdj);
      double maxAdj = MathMin(tpMax, tpPips + allowedAdj);
      finalTP = MathMax(minAdj, MathMin(tpPips, maxAdj));
      if(finalTP < tpMin) finalTP = tpMin;
      if(finalTP > tpMax) finalTP = tpMax;
     }

   // ── Conversión de Pips a Precio Real ──
   double slDist = finalSL * pipSize;
   double tpDist = finalTP * pipSize;
   if(slDist < minDist) { slDist = minDist; }
   if(tpDist < minDist) { tpDist = minDist; }

   // ── Calcular precios según Reglas Oficiales MT5 ──
   double sl, tp, entryPrice;
   if(action == "BUY")
     {
      entryPrice = ask;
      sl = NormalizeDouble(entryPrice - slDist, digits);
      tp = NormalizeDouble(entryPrice + tpDist, digits);
      if((bid - sl) < minDist) sl = NormalizeDouble(bid - minDist, digits);
      if((tp - bid) < minDist) tp = NormalizeDouble(bid + minDist, digits);
     }
   else // SELL
     {
      entryPrice = bid;
      sl = NormalizeDouble(entryPrice + slDist, digits);
      tp = NormalizeDouble(entryPrice - tpDist, digits);
      if((sl - ask) < minDist) sl = NormalizeDouble(ask + minDist, digits);
      if((ask - tp) < minDist) tp = NormalizeDouble(ask - minDist, digits);
     }

   // ── Validación de margen (doble check con leverage) ──
   if(leverage > 0)
     {
      double contractSize = SymbolInfoDouble(targetSymbol, SYMBOL_TRADE_CONTRACT_SIZE);
      double marginRequired = (lotSize * contractSize * entryPrice) / leverage;
      double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
      if(marginRequired > freeMargin)
        {
         Print("[CAPA 8] 🚨 Margen insuficiente para ", tradeId, " | Req: ", marginRequired, " | Libre: ", freeMargin);
         MarkTradeStatus(tradeId, lockToken, 0, 0.0, "api/mark-failed", 10018, "Insufficient margin");
         AddExecutedTrade(tradeId);
         return;
        }
     }

   // ── Ejecutar orden ──
   bool success = false;
   if(action == "BUY")
      success = trade.Buy(lotSize, targetSymbol, 0.0, sl, tp, "NEXUS:" + tradeId);
   else
      success = trade.Sell(lotSize, targetSymbol, 0.0, sl, tp, "NEXUS:" + tradeId);

   if(success)
     {
      // ── Obtener ticket ──
      ulong ticket = 0;
      int totalPos = PositionsTotal();
      for(int p = 0; p < totalPos; p++)
        {
         ulong posTicket = PositionGetTicket(p);
         if(posTicket == 0) continue;
         string posComment = PositionGetString(POSITION_COMMENT);
         if(StringFind(posComment, "NEXUS:" + tradeId) >= 0)
           {
            ticket = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
            break;
           }
        }
      if(ticket == 0) { Sleep(500); /* reintentar */ }
      if(ticket == 0) ticket = trade.ResultOrder();

      double execPrice = trade.ResultPrice();
      Print("[CAPA 8] ✅ Ejecutado: ", tradeId, " | Ticket: ", ticket,
            " | Lot: ", lotSize, " | SL: ", sl, " | TP: ", tp);

      MarkTradeStatus(tradeId, lockToken, ticket, execPrice, "api/confirm-execution", 0, "");
      AddExecutedTrade(tradeId);
      g_dailyTradeCount++;

      int s = ArraySize(g_trackedTrades);
      ArrayResize(g_trackedTrades, s + 1);
      g_trackedTrades[s].tradeId = tradeId;
      g_trackedTrades[s].symbol  = targetSymbol;
      g_trackedTrades[s].ticket  = ticket;
     }
   else
     {
      int   errCode = GetLastError();
      ulong retcode = trade.ResultRetcode();
      string msg = trade.ResultComment();
      Print("[CAPA 8] ❌ Fallo: ", tradeId, " | Error: ", errCode, " | Retcode: ", retcode, " | Msg: ", msg);
      SendBrokerIntelReport(tradeId, targetSymbol, "REJECTED", 0, 0, 0, 0, 0, 0, 0, 0, 0, (int)retcode, msg);
      MarkTradeStatus(tradeId, lockToken, 0, 0.0, "api/mark-failed", (int)retcode, msg);
      AddExecutedTrade(tradeId);
     }
  }

//+------------------------------------------------------------------+
//| NATIVE LOT CALCULATION — $Risk → Lots (broker-agnostic)
//+------------------------------------------------------------------+
double CalculateLotNative(string symbol, double riskDollar, double entryPrice, double slPrice)
  {
   double minLot   = SymbolInfoDouble(symbol, SYMBOL_VOLUME_MIN);
   double maxLot   = SymbolInfoDouble(symbol, SYMBOL_VOLUME_MAX);
   double stepLot  = SymbolInfoDouble(symbol, SYMBOL_VOLUME_STEP);
   double tickSize = SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickVal  = SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_VALUE);

   if(tickSize == 0 || tickVal == 0 || MathAbs(entryPrice - slPrice) < tickSize || riskDollar <= 0)
      return minLot;

   double riskPoints  = MathAbs(entryPrice - slPrice) / tickSize;
   double costPerLot  = riskPoints * tickVal;
   if(costPerLot == 0) return minLot;

   double exactLot = riskDollar / costPerLot;

   // ✅ FIX: MathFloor (never round UP — prevents exceeding capital)
   double finalLot = NormalizeDouble(MathFloor(exactLot / stepLot) * stepLot, 2);

   if(finalLot < minLot) finalLot = minLot;
   if(finalLot > maxLot) finalLot = maxLot;

   return finalLot;
  }

//+------------------------------------------------------------------+
//| MARK TRADE STATUS — Sends confirm-execution or mark-failed
//| Now includes ALL required fields: lockToken, mt5Ticket, execPrice
//+------------------------------------------------------------------+
void MarkTradeStatus(string tradeId, string lockToken, ulong mt5Ticket, double execPrice,
                     string endpoint, int errCode, string errReason)
  {
   string url     = InpBackendURL + "/" + endpoint;
   string headers = BuildAuthHeaders();
   char   post[], result[];
   string payload;

   if(endpoint == "api/confirm-execution")
     {
      payload = "{\"tradeId\":\"" + tradeId + "\""
              + ",\"lockToken\":\"" + lockToken + "\""
              + ",\"eaId\":\"" + InpEaId + "\""
              + ",\"mt5Ticket\":\"" + IntegerToString((long)mt5Ticket) + "\""
              + ",\"executionPrice\":" + DoubleToString(execPrice, 8)
              + "}";
     }
   else
     {
      payload = "{\"tradeId\":\"" + tradeId + "\""
              + ",\"errorCode\":" + IntegerToString(errCode)
              + ",\"reason\":\"" + errReason + "\""
              + "}";
     }

   StringToCharArray(payload, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, headers, 10000, post, ArraySize(post), result, headers);
   if(res != 200 && res != 201)
      Print("[CAPA 8] ⚠️ Status update falló para ", tradeId, " en /", endpoint, " | HTTP: ", res);
  }

//+------------------------------------------------------------------+
//| MONITOR OPEN POSITIONS — Detects closes and reports to Node.js
//+------------------------------------------------------------------+
void MonitorOpenPositions()
  {
   int size = ArraySize(g_trackedTrades);
   if(size == 0) return;

   for(int i = size - 1; i >= 0; i--)
     {
      ulong  ticket  = g_trackedTrades[i].ticket;
      string tradeId = g_trackedTrades[i].tradeId;
      string symbol  = g_trackedTrades[i].symbol;

      if(!PositionSelectByTicket(ticket))
        {
         double finalProfit = 0;
         double openPrice = 0;
         double closePrice = 0;
         double commission = 0;
         double swap = 0;
         double lotSize = 0;
         long timeOpen = 0;
         long timeClose = 0;

         // [FIX TICKET CEROS] HistorySelectByPosition() con fallback a HistorySelect 24h
         // Razón: HistorySelectByPosition devuelve 0 deals si el ticket fue capturado como
         // ResultOrder() en vez de POSITION_IDENTIFIER. El fallback 24h garantiza los datos.
         HistorySelectByPosition(ticket);
         int deals = HistoryDealsTotal();

         // FALLBACK: Si HistorySelectByPosition no encontró deals, usar HistorySelect 24h
         // y filtrar manualmente por DEAL_POSITION_ID == ticket
         bool usedFallback = false;
         if(deals == 0)
           {
            Print("[CAPA 8] ⚠️ HistorySelectByPosition devolvió 0 deals para ticket ", ticket, " — usando fallback 24h.");
            datetime histFrom = TimeCurrent() - 86400;
            datetime histTo   = TimeCurrent() + 3600;
            HistorySelect(histFrom, histTo);
            deals = HistoryDealsTotal();
            usedFallback = true;
           }

         for(int d = 0; d < deals; d++)
           {
            ulong dealTicket = HistoryDealGetTicket(d);
            long  entryType  = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);

            // Si usamos fallback 24h, filtrar por DEAL_POSITION_ID para aislar esta posición
            if(usedFallback)
              {
               ulong dealPosId = (ulong)HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
               if(dealPosId != ticket) continue;
              }

            // Acumular profit/commission/swap de todos los deals de esta posición
            finalProfit += HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
            commission  += HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
            swap        += HistoryDealGetDouble(dealTicket, DEAL_SWAP);

            // Deal de apertura: capturar precio, lote y tiempo de entrada
            if(entryType == DEAL_ENTRY_IN)
              {
               openPrice = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
               lotSize   = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
               timeOpen  = (long)HistoryDealGetInteger(dealTicket, DEAL_TIME);
              }
            // Deal de cierre: capturar precio y tiempo de salida
            if(entryType == DEAL_ENTRY_OUT || entryType == DEAL_ENTRY_INOUT)
              {
               closePrice = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
               timeClose  = (long)HistoryDealGetInteger(dealTicket, DEAL_TIME);
              }
           }

         Print("[CAPA 8] 🔒 Cerrado: ", tradeId, " | P&L: ", finalProfit);
         SendBrokerIntelReport(tradeId, symbol, "CLOSED", ticket, finalProfit, openPrice, closePrice, lotSize, commission, swap, timeOpen, timeClose, 0, "");

         // [C0] Actualizar contadores de racha para SendAccountState()
         if(finalProfit > 0)
           {
            g_consecutiveWins++;
            g_consecutiveLosses = 0; // Rompe la racha perdedora
           }
         else
           {
            g_consecutiveLosses++;
            g_consecutiveWins = 0;   // Rompe la racha ganadora
           }

         // Remove from tracked list
         for(int j = i; j < size - 1; j++)
            g_trackedTrades[j] = g_trackedTrades[j + 1];
         ArrayResize(g_trackedTrades, size - 1);
         size--;
        }
     }
  }

void SendBrokerIntelReport(string tradeId, string symbol, string actionType, ulong ticket, double profit, double openPrice, double closePrice, double lotSize, double commission, double swap, long timeOpen, long timeClose, int errorCode, string errorReason)
  {
   string brokerName = AccountInfoString(ACCOUNT_COMPANY);
   string url     = InpBackendURL + "/api/mt5_admin/broker-intel";
   string headers = BuildAuthHeaders();
   char   post[], result[];

   string payload = "{\"brokerName\":\"" + brokerName + "\""
                  + ",\"tradeId\":\"" + tradeId + "\""
                  + ",\"actionType\":\"" + actionType + "\""
                  + ",\"ticket\":" + IntegerToString((long)ticket)
                  + ",\"symbol\":\"" + symbol + "\""
                  + ",\"profit\":" + DoubleToString(profit, 2)
                  + ",\"openPrice\":" + DoubleToString(openPrice, 5)
                  + ",\"closePrice\":" + DoubleToString(closePrice, 5)
                  + ",\"lotSize\":" + DoubleToString(lotSize, 2)
                  + ",\"commission\":" + DoubleToString(commission, 2)
                  + ",\"swap\":" + DoubleToString(swap, 2)
                  + ",\"timeOpen\":" + IntegerToString(timeOpen)
                  + ",\"timeClose\":" + IntegerToString(timeClose)
                  + ",\"errorCode\":" + IntegerToString(errorCode)
                  + ",\"errorReason\":\"" + errorReason + "\""
                  + ",\"timestamp\":" + IntegerToString(TimeCurrent())
                  + "}";

   StringToCharArray(payload, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, headers, 10000, post, ArraySize(post), result, headers);
   if(res != 200 && res != 201)
      Print("[INTELIGENCIA BROKER] ⚠️ Fallo enviando reporte de operación: ", tradeId, " | HTTP: ", res);
   else
      Print("[INTELIGENCIA BROKER] ✅ Reporte de operación enviado: ", tradeId);
  }

//+------------------------------------------------------------------+
//| DUPLICATE PREVENTION
//+------------------------------------------------------------------+
bool IsTradeExecuted(string tradeId)
  {
   int size = ArraySize(executedTrades);
   for(int i = 0; i < size; i++)
      if(executedTrades[i] == tradeId) return true;
   return false;
  }

void AddExecutedTrade(string tradeId)
  {
   int size = ArraySize(executedTrades);
   ArrayResize(executedTrades, size + 1);
   executedTrades[size] = tradeId;
  }

//+------------------------------------------------------------------+
//| JSON PARSERS
//+------------------------------------------------------------------+
string ExtractString(string json, string key)
  {
   int keyPos = StringFind(json, key);
   if(keyPos < 0) return "";
   int colonPos = StringFind(json, ":", keyPos);
   if(colonPos < 0) return "";
   int q1 = StringFind(json, "\"", colonPos);
   if(q1 < 0) return "";
   int q2 = StringFind(json, "\"", q1 + 1);
   if(q2 < 0) return "";
   return StringSubstr(json, q1 + 1, q2 - q1 - 1);
  }

double ExtractDouble(string json, string key)
  {
   int keyPos = StringFind(json, key);
   if(keyPos < 0) return 0.0;
   int colonPos = StringFind(json, ":", keyPos);
   if(colonPos < 0) return 0.0;
   int commaPos = StringFind(json, ",", colonPos);
   int bracePos = StringFind(json, "}", colonPos);
   int endPos   = (commaPos < 0 || (bracePos > 0 && bracePos < commaPos)) ? bracePos : commaPos;
   if(endPos < 0) return 0.0;
   string numStr = StringSubstr(json, colonPos + 1, endPos - colonPos - 1);
   StringTrimLeft(numStr);
   StringTrimRight(numStr);
   return StringToDouble(numStr);
  }

//+------------------------------------------------------------------+
//| OHLCV PUMP — Sends candle batches to Nexus backend
//+------------------------------------------------------------------+
string SerializeBatchToJson(string targetSymbol, const MqlRates &rates[], int count, string tf)
  {
   string json = "{\"symbol\":\"" + targetSymbol + "\",\"timeframe\":\"" + tf + "\",\"candles\":[";
   for(int i = 0; i < count; i++)
     {
      json += "{";
      json += "\"time\":"   + IntegerToString(rates[i].time) + ",";
      json += "\"open\":"   + DoubleToString(rates[i].open, 5)  + ",";
      json += "\"high\":"   + DoubleToString(rates[i].high, 5)  + ",";
      json += "\"low\":"    + DoubleToString(rates[i].low, 5)   + ",";
      json += "\"close\":"  + DoubleToString(rates[i].close, 5) + ",";
      json += "\"volume\":" + IntegerToString(rates[i].tick_volume);
      json += "}";
      if(i < count - 1) json += ",";
     }
   json += "]}";
   return json;
  }

bool SendHistoryToNexus(string jsonPayload)
  {
   if(!IsServerAvailable()) return false;
   string url     = InpBackendURL + "/api/mt5/history";
   string headers = BuildAuthHeaders();
   char   post[], result[];

   StringToCharArray(jsonPayload, post, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(post, ArraySize(post) - 1);

   int res = WebRequest("POST", url, NULL, NULL, 8000, post, ArraySize(post), result, headers);
   if(IsServerFailureCode(res))
     {
      Print("[CAPA 8] ⚠️ OHLCV pump error. HTTP: ", res);
      RegisterServerError();
      return false;
     }
   if(res != 200 && res != 201)
     {
      Print("[CAPA 8] ⚠️ OHLCV pump error. HTTP: ", res);
      return false;
     }
   RegisterServerSuccess();
   return true;
  }

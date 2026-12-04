/**
 * Sample files shaped exactly like the real exports, for the tests and the
 * "Try it with a sample" button on the Import page. The trades are made up.
 */

const mt5Row = (cells: (string | number)[]) =>
  `<tr bgcolor="#FFFFFF" align=right>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;

/** A MetaTrader 5 "Trade History Report" (History > Report > HTML). */
export const MT5_SAMPLE = `<!DOCTYPE html>
<html><head><title>5012345: Trade History Report</title></head>
<body><div align=center>
<table cellspacing=1 cellpadding=3 border=0>
<tr align=center><th colspan=14 style="height: 25px"><div style="font: 10pt Tahoma"><b>Trade History Report</b></div></th></tr>
<tr align=left><th colspan=4 nowrap align=right>Name:</th><th colspan=10 nowrap align=left><b>Sample Trader</b></th></tr>
<tr align=left><th colspan=4 nowrap align=right>Account:</th><th colspan=10 nowrap align=left><b>5012345 (USD, Sample Broker-Server, real, Hedge)</b></th></tr>
<tr align=left><th colspan=4 nowrap align=right>Company:</th><th colspan=10 nowrap align=left><b>Sample Broker Ltd.</b></th></tr>
<tr align=left><th colspan=4 nowrap align=right>Date:</th><th colspan=10 nowrap align=left><b>2026.11.30 23:10</b></th></tr>
<tr><td nowrap colspan=14 style="height: 10px"></td></tr>
<tr align=center><th colspan=14 style="height: 25px"><div style="font: 10pt Tahoma"><b>Positions</b></div></th></tr>
<tr align=center bgcolor="#E5F0FC"><td nowrap><b>Time</b></td><td nowrap><b>Position</b></td><td nowrap><b>Symbol</b></td><td nowrap><b>Type</b></td><td class="hidden" colspan=1></td><td nowrap><b>Volume</b></td><td nowrap><b>Price</b></td><td nowrap><b>S / L</b></td><td nowrap><b>T / P</b></td><td nowrap><b>Time</b></td><td nowrap><b>Price</b></td><td nowrap><b>Commission</b></td><td nowrap><b>Swap</b></td><td nowrap colspan=2><b>Profit</b></td></tr>
${[
  [
    "2026.11.03 09:12:44",
    41001,
    "EURUSD.r",
    "buy",
    "",
    "1.00",
    "1.07520",
    "1.07320",
    "1.07920",
    "2026.11.03 13:40:02",
    "1.07920",
    "-7.00",
    "0.00",
    "400.00",
  ],
  [
    "2026.11.04 10:05:10",
    41002,
    "XAUUSD.r",
    "sell",
    "",
    "0.50",
    "2 655.40",
    "2 665.40",
    "2 635.40",
    "2026.11.04 11:31:55",
    "2 665.40",
    "-3.50",
    "0.00",
    "-500.00",
  ],
  [
    "2026.11.05 15:30:00",
    41003,
    "USDJPY.r",
    "buy",
    "",
    "2.00",
    "151.200",
    "150.900",
    "152.100",
    "2026.11.07 08:02:31",
    "152.100",
    "-14.00",
    "-12.40",
    "1 183.43",
  ],
  [
    "2026.11.10 08:00:12",
    41004,
    "GBPUSD.r",
    "sell",
    "",
    "1.50",
    "1.28710",
    "1.28910",
    "1.28110",
    "2026.11.10 16:44:09",
    "1.28500",
    "-10.50",
    "0.00",
    "315.00",
  ],
  [
    "2026.11.12 14:20:33",
    41005,
    "US30.cash",
    "buy",
    "",
    "1.00",
    "43 980.5",
    "43 880.5",
    "44 180.5",
    "2026.11.12 14:51:10",
    "43 880.5",
    "-2.00",
    "0.00",
    "-100.00",
  ],
  [
    "2026.11.18 07:45:00",
    41006,
    "BTCUSD",
    "buy",
    "",
    "0.10",
    "91 250.00",
    "89 750.00",
    "",
    "2026.11.19 09:10:00",
    "94 250.00",
    "-6.00",
    "-4.10",
    "300.00",
  ],
  [
    "2026.11.25 12:01:00",
    41007,
    "EURUSD.r",
    "sell",
    "",
    "0.5 / 1.00",
    "1.05410",
    "1.05610",
    "",
    "2026.11.25 18:22:47",
    "1.05010",
    "-3.50",
    "0.00",
    "200.00",
  ],
]
  .map((r) => mt5Row(r).replace("<td></td>", '<td class="hidden" colspan=1></td>'))
  .join("\n")}
<tr><td nowrap colspan=14 style="height: 10px"></td></tr>
<tr align=center><th colspan=14 style="height: 25px"><div style="font: 10pt Tahoma"><b>Orders</b></div></th></tr>
<tr align=center bgcolor="#E5F0FC"><td nowrap><b>Open Time</b></td><td nowrap><b>Order</b></td><td nowrap><b>Symbol</b></td><td nowrap><b>Type</b></td><td nowrap><b>Volume</b></td><td nowrap><b>Price</b></td><td nowrap><b>S / L</b></td><td nowrap><b>T / P</b></td><td nowrap><b>Time</b></td><td nowrap><b>State</b></td><td nowrap colspan=4><b>Comment</b></td></tr>
${mt5Row(["2026.11.03 09:12:44", 51001, "EURUSD.r", "buy", "1.00 / 1.00", "market", "1.07320", "1.07920", "2026.11.03 09:12:44", "filled", ""])}
<tr><td nowrap colspan=14 style="height: 10px"></td></tr>
<tr align=center><th colspan=14 style="height: 25px"><div style="font: 10pt Tahoma"><b>Deals</b></div></th></tr>
<tr align=center bgcolor="#E5F0FC"><td nowrap><b>Time</b></td><td nowrap><b>Deal</b></td><td nowrap><b>Symbol</b></td><td nowrap><b>Type</b></td><td nowrap><b>Direction</b></td><td nowrap><b>Volume</b></td><td nowrap><b>Price</b></td><td nowrap><b>Order</b></td><td nowrap><b>Commission</b></td><td nowrap><b>Fee</b></td><td nowrap><b>Swap</b></td><td nowrap><b>Profit</b></td><td nowrap><b>Balance</b></td><td nowrap><b>Comment</b></td></tr>
${mt5Row(["2026.11.01 10:00:00", 1, "", "balance", "", "", "", "", "0.00", "0.00", "0.00", "10 000.00", "10 000.00", "Deposit"])}
${mt5Row(["2026.11.20 10:00:00", 2, "", "balance", "", "", "", "", "0.00", "0.00", "0.00", "2 000.00", "12 000.00", "Deposit"])}
${mt5Row(["2026.11.28 10:00:00", 3, "", "balance", "", "", "", "", "0.00", "0.00", "0.00", "-1 500.00", "10 500.00", "Withdrawal"])}
<tr><td nowrap colspan=14 style="height: 10px"></td></tr>
<tr align=right><td colspan=3>Balance:</td><td colspan=2><b>12 235.43</b></td><td></td><td colspan=3>Free Margin:</td><td colspan=2><b>12 235.43</b></td></tr>
</table></div></body></html>`;

/** A MetaTrader 4 "Detailed Statement". */
export const MT4_SAMPLE = `<html><head><title>Statement: 2093311</title></head><body>
<div align=center><div style="font: 20pt Times New Roman"><b>Sample Broker Ltd.</b></div><br>
<table cellspacing=1 cellpadding=3 border=0>
<tr align=left><td colspan=2><b>Account: 2093311</b></td><td colspan=5><b>Name: Sample Trader</b></td><td colspan=2><b>Currency: USD</b></td><td colspan=2><b>Leverage: 1:100</b></td><td colspan=3 align=right><b>2026 November 30, 23:59</b></td></tr>
<tr align=left><td colspan=13><b>Closed Transactions:</b></td></tr>
<tr align=center bgcolor="#C0C0C0"><td>Ticket</td><td nowrap>Open Time</td><td>Type</td><td>Size</td><td>Item</td><td>Price</td><td>S / L</td><td>T / P</td><td nowrap>Close Time</td><td>Price</td><td>Commission</td><td>Taxes</td><td>Swap</td><td>Profit</td></tr>
<tr align=right><td>700001</td><td class=msdate nowrap>2026.11.01 08:00:00</td><td>balance</td><td colspan=10 align=left>Deposit</td><td class=mspt>5 000.00</td></tr>
<tr bgcolor="#E0E0E0" align=right><td title="#123">700010</td><td class=msdate nowrap>2026.11.03 10:00:00</td><td>buy</td><td class=mspt>0.50</td><td>gbpusd</td><td style="mso-number-format:0\\.00000;">1.27100</td><td style="mso-number-format:0\\.00000;">1.26900</td><td style="mso-number-format:0\\.00000;">1.27500</td><td class=msdate nowrap>2026.11.03 15:20:00</td><td style="mso-number-format:0\\.00000;">1.27500</td><td class=mspt>-3.50</td><td class=mspt>0.00</td><td class=mspt>0.00</td><td class=mspt>200.00</td></tr>
<tr align=right><td>700011</td><td class=msdate nowrap>2026.11.04 09:30:00</td><td>sell</td><td class=mspt>0.20</td><td>xauusdm</td><td>2 660.00</td><td>2 670.00</td><td>2 640.00</td><td class=msdate nowrap>2026.11.04 12:10:00</td><td>2 670.00</td><td class=mspt>-1.40</td><td class=mspt>0.00</td><td class=mspt>0.00</td><td class=mspt>-200.00</td></tr>
<tr bgcolor="#E0E0E0" align=right><td>700012</td><td class=msdate nowrap>2026.11.05 11:00:00</td><td>buy limit</td><td class=mspt>0.10</td><td>eurusd</td><td>1.07000</td><td>1.06800</td><td>1.07400</td><td class=msdate nowrap>2026.11.05 18:00:00</td><td>1.07210</td><td colspan=4 align=right>cancelled</td></tr>
<tr align=right><td colspan=10>&nbsp;</td><td class=mspt>-4.90</td><td class=mspt>0.00</td><td class=mspt>0.00</td><td class=mspt>0.00</td></tr>
<tr><td colspan=13><b>Open Trades:</b></td></tr>
<tr align=right><td colspan=2>Balance:</td><td colspan=2 class=mspt>4 995.10</td></tr>
</table></div></body></html>`;

/** cTrader History export (CSV). */
export const CTRADER_SAMPLE = `"Position ID","Symbol","Opening Direction","Opening Time (UTC+0)","Closing Time (UTC+0)","Entry Price","Closing Price","Closing Quantity","Net USD","Commissions","Swap","Gross USD","Balance USD"
"88001","EURUSD","Buy","04/11/2026 09:00:00.000","04/11/2026 12:30:00.000","1.07500","1.07800","0.30 Lots","86.40","-3.60","0.00","90.00","10086.40"
"88002","GBPJPY","Sell","05/11/2026 14:00:00.000","06/11/2026 08:15:00.000","195.400","195.900","0.20 Lots","-68.21","-2.40","-0.50","-65.31","10018.19"
"88003","XAUUSD","Buy","13/11/2026 07:05:00.000","13/11/2026 09:45:00.000","2610.50","2622.50","0.10 Lots","117.80","-2.20","0.00","120.00","10135.99"`;

/** TradingView Paper Trading > History > Export (orders). */
export const TV_ORDERS_SAMPLE = `Symbol,Side,Type,Qty,Limit Price,Stop Price,Fill Price,Status,Commission,Leverage,Margin,Placing Time,Closing Time,Order ID
BINANCE:BTCUSDT,Buy,Market,0.2,,,90000,Filled,,,,2026-11-02 10:00:00,2026-11-02 10:00:00,1001
BINANCE:BTCUSDT,Sell,Limit,0.1,91500,,91500,Filled,,,,2026-11-02 10:05:00,2026-11-02 14:00:00,1002
BINANCE:BTCUSDT,Sell,Stop,0.1,,89500,89500,Filled,,,,2026-11-02 10:05:00,2026-11-03 09:00:00,1003
FX:EURUSD,Sell,Market,20000,,,1.0800,Filled,,,,2026-11-04 08:00:00,2026-11-04 08:00:00,1004
FX:EURUSD,Buy,Market,20000,,,1.0750,Filled,,,,2026-11-04 08:00:00,2026-11-04 17:30:00,1005
FX:EURUSD,Buy,Limit,10000,1.0600,,,Cancelled,,,,2026-11-05 08:00:00,2026-11-06 08:00:00,1006`;

/** TradingView Paper Trading > Balance history > Export (newest first). */
export const TV_BALANCE_SAMPLE = `Time,Balance Before,Balance After,Realized P&L (value),Realized P&L (currency),Action
2026-11-03 09:00:00,100150.00,100050.00,-100.00,USD,"Close long position for symbol BINANCE:BTCUSDT at price 89500 for 0.1 units. Position AVG Price was 90500.00, currency: USD, rate: 1.000, point value: 1.000"
2026-11-02 14:00:00,100000.00,100150.00,150.00,USD,"Close long position for symbol BINANCE:BTCUSDT at price 91500 for 0.1 units. Position AVG Price was 90000.00, currency: USD, rate: 1.000, point value: 1.000"
2026-11-01 08:00:00,0.00,100000.00,,USD,"Initial deposit"`;

/** A home-made spreadsheet with its own column names. */
export const PLAIN_CSV_SAMPLE = `Date In;Date Out;Pair;Dir;Lots;In;Out;Result
2026-11-02 08:00;2026-11-02 11:00;EURUSD;long;0,50;1,0700;1,0740;200,00
2026-11-03 09:00;2026-11-03 10:00;GBPUSD;short;0,20;1,2800;1,2830;-60,00`;

/** NinjaTrader: Trade Performance > Trades > right-click > Export (CSV). US dates. */
export const NINJA_SAMPLE = `Trade number,Instrument,Account,Strategy,Market pos.,Qty,Entry price,Exit price,Entry time,Exit time,Entry name,Exit name,Profit,Cum. net profit,Commission,MAE,MFE,ETD,Bars
1,ES 12-26,Sim101,,Long,1,6050.25,6058.50,12/3/2026 9:31:12 AM,12/3/2026 10:05:40 AM,Entry,Exit,$412.50,$412.50,$4.12,$50.00,$500.00,$87.50,7
2,NQ 12-26,Sim101,,Short,2,21500.00,21520.00,12/3/2026 1:15:00 PM,12/3/2026 1:40:00 PM,Entry,Stop loss,($800.00),($387.50),$8.24,$800.00,$120.00,$920.00,5`;

/** Tradovate: Account > Performance > Export (CSV). Each row is a buy fill and a sell fill. */
export const TRADOVATE_SAMPLE = `symbol,_priceFormat,_priceFormatType,_tickSize,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration
MESZ6,-2,0,0.25,111,112,1,6050.25,6058.50,$41.25,12/03/2026 09:31:12,12/03/2026 10:05:40,34min 28sec
MNQZ6,-2,0,0.25,114,113,2,21520.00,21500.00,$(80.00),12/03/2026 13:40:00,12/03/2026 13:15:00,25min`;

//+------------------------------------------------------------------+
//| EconomicCalendarExport.mq5                                        |
//| Service: เขียนปฏิทินข่าวเศรษฐกิจของ MT5 ลงไฟล์ JSON ทุก 5 นาที        |
//| ให้ sync_mt5.py อ่านแล้วส่งขึ้น Supabase (ตาราง trading.economic_events)|
//|                                                                  |
//| ไฟล์อยู่ที่ %APPDATA%\MetaQuotes\Terminal\Common\Files\           |
//|              economic_calendar.json                              |
//| ไม่ใช่ EA ไม่เปิดกราฟ ไม่เทรด และไม่ผูกกับบัญชีที่ล็อกอินอยู่              |
//+------------------------------------------------------------------+
#property service
#property copyright "dashboard-trading-shadcn"
#property version   "1.00"

input int    DaysBack      = 7;                        // ดึงย้อนหลังกี่วัน
input int    DaysAhead     = 14;                       // ดึงล่วงหน้ากี่วัน
input int    IntervalSec   = 300;                      // เขียนไฟล์ทุกกี่วินาที
input string OutputFile    = "economic_calendar.json"; // ชื่อไฟล์ใน Common\Files

//--- Escape a string for JSON
string JsonStr(const string s)
  {
   string out = "";
   int n = StringLen(s);
   for(int i = 0; i < n; i++)
     {
      ushort c = StringGetCharacter(s, i);
      if(c == '"')       out += "\\\"";
      else if(c == '\\') out += "\\\\";
      else if(c == '\n') out += "\\n";
      else if(c == '\r') out += "\\r";
      else if(c == '\t') out += "\\t";
      else if(c < 32)    out += StringFormat("\\u%04x", c);
      else               out += ShortToString(c);
     }
   return "\"" + out + "\"";
  }

string JsonNum(const bool has, const double v)
  {
   if(!has || !MathIsValidNumber(v))
      return "null";
   return DoubleToString(v, 6);
  }

//--- UTC ISO-8601 from a datetime that is already UTC
string IsoUtc(const datetime t)
  {
   MqlDateTime d;
   TimeToStruct(t, d);
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02dZ", d.year, d.mon, d.day, d.hour, d.min, d.sec);
  }

string IsoDate(const datetime t)
  {
   if(t <= 0)
      return "null";
   MqlDateTime d;
   TimeToStruct(t, d);
   return StringFormat("\"%04d-%02d-%02d\"", d.year, d.mon, d.day);
  }

//--- Trade server offset from UTC in seconds, rounded to 15 minutes.
//    Calendar times are in trade server time, and the sync script switches
//    accounts (and brokers), so we work it out again on every export.
long ServerOffsetSec()
  {
   long diff = (long)(TimeTradeServer() - TimeGMT());
   return (long)MathRound(diff / 900.0) * 900;
  }

bool ExportCalendar()
  {
   // ระหว่างที่ sync_mt5.py สลับบัญชี MT5 อาจยังไม่ต่อเซิร์ฟเวอร์ เวลาเซิร์ฟเวอร์จะเชื่อไม่ได้ ข้ามรอบนี้ไป
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
     {
      Print("MT5 ยังไม่ได้ต่อเซิร์ฟเวอร์ ข้ามรอบนี้");
      return false;
     }
   long offset = ServerOffsetSec();
   datetime server_now = TimeTradeServer();
   datetime from = server_now - DaysBack * 86400;
   datetime to   = server_now + DaysAhead * 86400;

   MqlCalendarValue values[];
   ResetLastError();
   int total = CalendarValueHistory(values, from, to);
   if(total < 0)
     {
      PrintFormat("CalendarValueHistory failed, error %d (MT5 ต่ออินเทอร์เน็ตอยู่ไหม?)", GetLastError());
      return false;
     }

   string body = "";
   int written = 0;
   for(int i = 0; i < total; i++)
     {
      MqlCalendarEvent ev;
      if(!CalendarEventById(values[i].event_id, ev))
         continue;
      MqlCalendarCountry co;
      if(!CalendarCountryById(ev.country_id, co))
         continue;

      string unit = EnumToString(ev.unit);
      StringReplace(unit, "CALENDAR_UNIT_", "");
      StringToLower(unit);

      datetime t_utc = (datetime)((long)values[i].time - offset);

      string row = "{";
      row += "\"value_id\":" + IntegerToString((long)values[i].id);
      row += ",\"event_id\":" + IntegerToString((long)ev.id);
      row += ",\"event_code\":" + JsonStr(ev.event_code);
      row += ",\"event_name\":" + JsonStr(ev.name);
      row += ",\"country_id\":" + IntegerToString((long)co.id);
      row += ",\"country_code\":" + JsonStr(co.code);
      row += ",\"currency\":" + JsonStr(co.currency);
      row += ",\"time_utc\":\"" + IsoUtc(t_utc) + "\"";
      row += ",\"period\":" + IsoDate(values[i].period);
      row += ",\"importance\":" + IntegerToString((int)ev.importance);
      row += ",\"event_type\":" + IntegerToString((int)ev.type);
      row += ",\"sector\":" + IntegerToString((int)ev.sector);
      row += ",\"frequency\":" + IntegerToString((int)ev.frequency);
      row += ",\"unit\":" + JsonStr(unit);
      row += ",\"multiplier\":" + IntegerToString((int)ev.multiplier);
      row += ",\"digits\":" + IntegerToString((int)ev.digits);
      row += ",\"actual\":" + JsonNum(values[i].HasActualValue(), values[i].GetActualValue());
      row += ",\"forecast\":" + JsonNum(values[i].HasForecastValue(), values[i].GetForecastValue());
      row += ",\"previous\":" + JsonNum(values[i].HasPreviousValue(), values[i].GetPreviousValue());
      row += ",\"revised_previous\":" + JsonNum(values[i].HasRevisedValue(), values[i].GetRevisedValue());
      row += ",\"impact\":" + IntegerToString((int)values[i].impact_type);
      row += ",\"source_url\":" + JsonStr(ev.source_url);
      row += "}";

      body += (written > 0 ? ",\n" : "\n") + row;
      written++;
     }

   string json = "{";
   json += "\"exported_at\":\"" + IsoUtc(TimeGMT()) + "\"";
   json += ",\"server_offset_sec\":" + IntegerToString(offset);
   json += ",\"range_from\":\"" + IsoUtc((datetime)((long)from - offset)) + "\"";
   json += ",\"range_to\":\"" + IsoUtc((datetime)((long)to - offset)) + "\"";
   json += ",\"terminal_language\":" + JsonStr(TerminalInfoString(TERMINAL_LANGUAGE));
   json += ",\"events\":[" + body + "\n]}";

   // write to a temp file first, then swap it in, so the Python side never reads half a file
   string tmp = OutputFile + ".tmp";
   int h = FileOpen(tmp, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON, 0, CP_UTF8);
   if(h == INVALID_HANDLE)
     {
      PrintFormat("เปิดไฟล์ %s ไม่ได้ error %d", tmp, GetLastError());
      return false;
     }
   FileWriteString(h, json);
   FileClose(h);
   if(!FileMove(tmp, FILE_COMMON, OutputFile, FILE_COMMON | FILE_REWRITE))
     {
      PrintFormat("ย้ายไฟล์ไป %s ไม่ได้ error %d", OutputFile, GetLastError());
      return false;
     }
   PrintFormat("เขียนข่าว %d รายการลง Common\\Files\\%s (server GMT%+.1f)", written, OutputFile, offset / 3600.0);
   return true;
  }

void OnStart()
  {
   Print("EconomicCalendarExport เริ่มทำงาน");
   while(!IsStopped())
     {
      ExportCalendar();
      for(int s = 0; s < IntervalSec && !IsStopped(); s++)
         Sleep(1000);
     }
   Print("EconomicCalendarExport หยุดทำงาน");
  }
//+------------------------------------------------------------------+

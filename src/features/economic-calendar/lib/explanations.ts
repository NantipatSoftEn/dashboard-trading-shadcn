/**
 * Short Thai explanations for the high-impact releases that come up most often.
 * Matched on the English MT5 event name (plus currency where the same name exists in many countries).
 * Events not listed here show their English name only.
 */
type Explanation = {
  currency?: string
  match: RegExp
  text: string
}

const EXPLANATIONS: Explanation[] = [
  // ---- United States ----
  {
    currency: 'USD',
    match: /fed interest rate decision|fomc (rate|statement)/i,
    text: 'ประชุม Fed ตัดสินดอกเบี้ยนโยบายของสหรัฐฯ ข่าวแรงที่สุดตัวหนึ่ง ขึ้นดอกเบี้ยหรือส่งสัญญาณเข้มงวด (hawkish) มักทำให้ USD แข็งและทองลง ลดดอกเบี้ยหรือ dovish มักทำให้ USD อ่อนและทองขึ้น ระวังช่วงแถลงข่าวของประธาน Fed ครึ่งชั่วโมงหลังประกาศ',
  },
  {
    currency: 'USD',
    match: /fomc (meeting )?minutes/i,
    text: 'บันทึกการประชุม Fed ครั้งก่อน ตลาดดูว่ากรรมการเอียงไปทางขึ้นหรือลดดอกเบี้ย เนื้อหา hawkish มักหนุน USD กดทอง',
  },
  {
    currency: 'USD',
    match: /fed chair|powell/i,
    text: 'ประธาน Fed พูด ตลาดจับคำที่บอกทิศทางดอกเบี้ย ราคาเหวี่ยงได้แรงระหว่างพูด',
  },
  {
    currency: 'USD',
    match: /^nonfarm payrolls/i,
    text: 'Non-Farm Payrolls (NFP) จำนวนการจ้างงานนอกภาคเกษตรของสหรัฐฯ ออกศุกร์แรกของเดือน ตัวเลขสูงกว่าคาดแปลว่าเศรษฐกิจแข็ง มักหนุน USD และกดทอง ต่ำกว่าคาดตรงข้าม ทองมักเหวี่ยงแรงหลายร้อยจุดในไม่กี่นาที',
  },
  {
    currency: 'USD',
    match: /adp nonfarm employment/i,
    text: 'ตัวเลขจ้างงานเอกชนจาก ADP ออกก่อน NFP 2 วัน ตลาดใช้เดา NFP สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /^unemployment rate/i,
    text: 'อัตราว่างงานสหรัฐฯ ออกพร้อม NFP ตัวเลขสูงขึ้น (แย่) มักกด USD และหนุนทอง',
  },
  {
    currency: 'USD',
    match: /average hourly earnings/i,
    text: 'ค่าแรงเฉลี่ยรายชั่วโมง ออกพร้อม NFP เป็นสัญญาณเงินเฟ้อจากค่าแรง สูงกว่าคาดมักหนุน USD กดทอง',
  },
  {
    currency: 'USD',
    match: /initial jobless claims/i,
    text: 'จำนวนคนยื่นขอสวัสดิการว่างงานครั้งแรก ออกทุกพฤหัส ตัวเลขสูง (แย่) มักกด USD หนุนทอง',
  },
  {
    currency: 'USD',
    match: /jolts/i,
    text: 'JOLTS ตำแหน่งงานว่างในสหรัฐฯ สูงกว่าคาดแปลว่าตลาดแรงงานตึงตัว มักหนุน USD',
  },
  {
    currency: 'USD',
    match: /^core cpi/i,
    text: 'Core CPI เงินเฟ้อผู้บริโภคไม่รวมอาหารและพลังงาน ตัวที่ Fed ดูมาก สูงกว่าคาดมักทำให้ USD แข็งและทองลงแรง',
  },
  {
    currency: 'USD',
    match: /^cpi\b/i,
    text: 'CPI ดัชนีราคาผู้บริโภค (เงินเฟ้อ) ของสหรัฐฯ สูงกว่าคาดทำให้ตลาดคาดว่า Fed จะไม่ลดดอกเบี้ย มักหนุน USD กดทอง',
  },
  {
    currency: 'USD',
    match: /core pce price index/i,
    text: 'Core PCE เงินเฟ้อตัวที่ Fed ใช้เป็นเป้าหมายจริง สูงกว่าคาดมักหนุน USD กดทอง',
  },
  {
    currency: 'USD',
    match: /^(core )?ppi/i,
    text: 'PPI ดัชนีราคาผู้ผลิต เป็นสัญญาณเงินเฟ้อต้นทาง สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /^gdp/i,
    text: 'GDP การเติบโตเศรษฐกิจสหรัฐฯ รายไตรมาส (ประกาศ 3 รอบ: Advance, Second, Third) สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /^(core )?retail sales/i,
    text: 'ยอดค้าปลีก สะท้อนการใช้จ่ายของผู้บริโภคซึ่งเป็นเศรษฐกิจส่วนใหญ่ของสหรัฐฯ สูงกว่าคาดมักหนุน USD กดทอง',
  },
  {
    currency: 'USD',
    match: /ism manufacturing pmi/i,
    text: 'ISM ภาคการผลิต เหนือ 50 = ขยายตัว ต่ำกว่า 50 = หดตัว สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /ism (non-manufacturing|services) pmi/i,
    text: 'ISM ภาคบริการ ภาคใหญ่ที่สุดของเศรษฐกิจสหรัฐฯ เหนือ 50 = ขยายตัว สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /michigan consumer sentiment/i,
    text: 'ความเชื่อมั่นผู้บริโภค ม.มิชิแกน มีตัวคาดการณ์เงินเฟ้อของผู้บริโภคออกพร้อมกัน สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /cb consumer confidence/i,
    text: 'ความเชื่อมั่นผู้บริโภค Conference Board สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /durable goods orders/i,
    text: 'ยอดสั่งซื้อสินค้าคงทน (รถ เครื่องจักร) บอกการลงทุนของธุรกิจ สูงกว่าคาดมักหนุน USD',
  },
  {
    currency: 'USD',
    match: /crude oil inventories/i,
    text: 'สต็อกน้ำมันดิบสหรัฐฯ (EIA) ออกทุกพุธ สต็อกเพิ่มมากกว่าคาดมักกดราคาน้ำมัน กระทบ CAD และน้ำมันมากกว่าทอง',
  },
  // ---- Other central banks ----
  {
    currency: 'EUR',
    match:
      /ecb (interest rate|deposit facility|marginal lending|main refinancing)|ecb monetary policy/i,
    text: 'ECB ตัดสินดอกเบี้ยยูโรโซน ขึ้นดอกเบี้ยหรือ hawkish มักทำให้ EUR แข็ง ตามด้วยแถลงข่าวของประธาน ECB',
  },
  {
    currency: 'GBP',
    match: /boe interest rate|bank of england/i,
    text: 'ธนาคารกลางอังกฤษ (BoE) ตัดสินดอกเบี้ย ขึ้นดอกเบี้ยหรือ hawkish มักทำให้ GBP แข็ง',
  },
  {
    currency: 'JPY',
    match: /boj interest rate|boj monetary policy/i,
    text: 'ธนาคารกลางญี่ปุ่น (BoJ) ตัดสินดอกเบี้ย ส่งสัญญาณขึ้นดอกเบี้ยมักทำให้ JPY แข็งแรง',
  },
  // ---- Generic, any currency ----
  {
    match: /^(core )?cpi\b/i,
    text: 'CPI ดัชนีราคาผู้บริโภค (เงินเฟ้อ) สูงกว่าคาดทำให้ธนาคารกลางมีโอกาสขึ้นดอกเบี้ย มักหนุนค่าเงินประเทศนั้น',
  },
  {
    match: /^gdp/i,
    text: 'GDP การเติบโตเศรษฐกิจ สูงกว่าคาดมักหนุนค่าเงินประเทศนั้น',
  },
  {
    match: /^unemployment rate/i,
    text: 'อัตราว่างงาน ตัวเลขสูงขึ้น (แย่) มักกดค่าเงินประเทศนั้น',
  },
]

export function explainEvent(
  name: string,
  currency: string | null
): string | null {
  for (const e of EXPLANATIONS) {
    if (e.currency && e.currency !== currency) continue
    if (e.match.test(name)) return e.text
  }
  return null
}

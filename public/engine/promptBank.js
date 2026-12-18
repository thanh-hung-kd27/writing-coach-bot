(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IeltsPromptBank = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
/**
 * Curated IELTS Academic Writing prompt bank:
 * - Task 1: All 7 standard types (Line Graph, Bar Chart, Pie Chart, Table, Mixed Charts, Map, Process)
 *   with light-mode SVG/table visuals and structured ground-truth data for factual verification.
 * - Task 2: Representative prompts across all 5 IELTS essay types with prompt-structure metadata.
 */

const TASK1_TYPES = [
  { id: 'line_graph', label: 'Line Graph (Biểu đồ đường)' },
  { id: 'bar_chart', label: 'Bar Chart (Biểu đồ cột)' },
  { id: 'pie_chart', label: 'Pie Chart (Biểu đồ tròn)' },
  { id: 'table', label: 'Table (Bảng số liệu)' },
  { id: 'mixed', label: 'Mixed Charts (Biểu đồ kết hợp)' },
  { id: 'map', label: 'Map (Bản đồ thay đổi)' },
  { id: 'process', label: 'Process (Quy trình)' }
];

const TASK1_PROMPTS = [
  // 1. LINE GRAPH
  {
    id: 't1_line_energy',
    subType: 'line_graph',
    subTypeLabel: 'Line Graph',
    title: 'Tiêu thụ năng lượng tại châu Âu (2000–2020)',
    prompt:
      'The line graph below shows the consumption of three types of energy (coal, natural gas, and renewable energy) in a European country between 2000 and 2020. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Energy Consumption (% of Total Demand, 2000–2020)',
    groundTruth: {
      kind: 'trend_chart',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [2000, 2005, 2010, 2015, 2020, 45, 38, 30, 24, 20, 40, 44, 48, 46, 10, 14, 19, 28, 35, 25, 60, 15, 0],
      keyEntities: ['coal', 'natural gas', 'gas', 'renewable'],
      factsSummary:
        'Coal: 45% (2000) → 38% (2005) → 30% (2010) → 24% (2015) → 20% (2020). Natural Gas: 40% (2000) → 44% (2005) → peak 48% (2010) → 46% (2015) → 45% (2020). Renewable: 10% (2000) → 14% (2005) → 19% (2010) → 28% (2015) → 35% (2020).'
    },
    visualHtml: `<svg viewBox="0 0 560 224" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="224" rx="6" fill="#FFFFFF"/>
      <g stroke="#E5E7EB" stroke-width="1">
        <line x1="54" y1="34" x2="524" y2="34"/>
        <line x1="54" y1="72" x2="524" y2="72"/>
        <line x1="54" y1="110" x2="524" y2="110"/>
        <line x1="54" y1="148" x2="524" y2="148"/>
        <line x1="54" y1="186" x2="524" y2="186"/>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="end">
        <text x="46" y="38">60%</text><text x="46" y="76">45%</text><text x="46" y="114">30%</text><text x="46" y="152">15%</text><text x="46" y="190">0%</text>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="middle">
        <text x="70" y="206">2000</text><text x="180" y="206">2005</text><text x="290" y="206">2010</text><text x="400" y="206">2015</text><text x="510" y="206">2020</text>
      </g>
      <polyline fill="none" stroke="#B91C1C" stroke-width="2.5" points="70,72 180,90 290,110 400,125 510,135"/>
      <g fill="#B91C1C"><circle cx="70" cy="72" r="3.5"/><circle cx="180" cy="90" r="3.5"/><circle cx="290" cy="110" r="3.5"/><circle cx="400" cy="125" r="3.5"/><circle cx="510" cy="135" r="3.5"/></g>
      <polyline fill="none" stroke="#1D4ED8" stroke-width="2.5" points="70,85 180,75 290,64 400,69 510,72"/>
      <g fill="#1D4ED8"><circle cx="70" cy="85" r="3.5"/><circle cx="180" cy="75" r="3.5"/><circle cx="290" cy="64" r="3.5"/><circle cx="400" cy="69" r="3.5"/><circle cx="510" cy="72" r="3.5"/></g>
      <polyline fill="none" stroke="#0F766E" stroke-width="2.5" points="70,161 180,151 290,138 400,115 510,97"/>
      <g fill="#0F766E"><circle cx="70" cy="161" r="3.5"/><circle cx="180" cy="151" r="3.5"/><circle cx="290" cy="138" r="3.5"/><circle cx="400" cy="115" r="3.5"/><circle cx="510" cy="97" r="3.5"/></g>
      <g font-size="11" fill="#374151">
        <rect x="96" y="11" width="12" height="3" rx="1.5" fill="#B91C1C"/><text x="114" y="16">Coal</text>
        <rect x="194" y="11" width="12" height="3" rx="1.5" fill="#1D4ED8"/><text x="212" y="16">Natural Gas</text>
        <rect x="330" y="11" width="12" height="3" rx="1.5" fill="#0F766E"/><text x="348" y="16">Renewable Energy</text>
      </g>
    </svg>`
  },
  {
    id: 't1_line_internet',
    subType: 'line_graph',
    subTypeLabel: 'Line Graph',
    title: 'Tỷ lệ dùng Internet hằng ngày theo độ tuổi (2005–2025)',
    prompt:
      'The line graph illustrates the percentage of people using the internet daily across three age groups (18–29, 30–49, and 50+) in one country from 2005 to 2025. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Daily Internet Usage by Age Group (%, 2005–2025)',
    groundTruth: {
      kind: 'trend_chart',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [2005, 2010, 2015, 2020, 2025, 18, 29, 30, 49, 50, 55, 75, 88, 95, 98, 38, 58, 74, 86, 91, 14, 24, 42, 60, 72, 100, 25, 0],
      keyEntities: ['18', '30', '50', 'internet', 'age'],
      factsSummary:
        '18–29: 55% (2005) → 98% (2025). 30–49: 38% (2005) → 91% (2025). 50+: 14% (2005) → 72% (2025).'
    },
    visualHtml: `<svg viewBox="0 0 560 224" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="224" rx="6" fill="#FFFFFF"/>
      <g stroke="#E5E7EB" stroke-width="1">
        <line x1="54" y1="34" x2="524" y2="34"/><line x1="54" y1="72" x2="524" y2="72"/>
        <line x1="54" y1="110" x2="524" y2="110"/><line x1="54" y1="148" x2="524" y2="148"/><line x1="54" y1="186" x2="524" y2="186"/>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="end">
        <text x="46" y="38">100%</text><text x="46" y="76">75%</text><text x="46" y="114">50%</text><text x="46" y="152">25%</text><text x="46" y="190">0%</text>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="middle">
        <text x="70" y="206">2005</text><text x="180" y="206">2010</text><text x="290" y="206">2015</text><text x="400" y="206">2020</text><text x="510" y="206">2025</text>
      </g>
      <polyline fill="none" stroke="#1D4ED8" stroke-width="2.5" points="70,102 180,72 290,52 400,42 510,37"/>
      <polyline fill="none" stroke="#B45309" stroke-width="2.5" points="70,128 180,98 290,74 400,55 510,48"/>
      <polyline fill="none" stroke="#475569" stroke-width="2.5" stroke-dasharray="5 3" points="70,165 180,150 290,122 400,95 510,77"/>
      <g font-size="11" fill="#374151">
        <rect x="108" y="11" width="12" height="3" rx="1.5" fill="#1D4ED8"/><text x="126" y="16">18–29 yrs</text>
        <rect x="236" y="11" width="12" height="3" rx="1.5" fill="#B45309"/><text x="254" y="16">30–49 yrs</text>
        <rect x="364" y="11" width="12" height="3" rx="1.5" fill="#475569"/><text x="382" y="16">50+ yrs</text>
      </g>
    </svg>`
  },

  // 2. BAR CHART
  {
    id: 't1_bar_leisure',
    subType: 'bar_chart',
    subTypeLabel: 'Bar Chart',
    title: 'Thời gian giải trí hằng tuần theo nhóm tuổi (2022)',
    prompt:
      'The bar chart compares the average number of hours per week spent on four leisure activities (watching TV, reading, exercising, and social media) by adults aged 20–35 and 55–70 in 2022. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Weekly Leisure Activities by Age Group (Hours/Week, 2022)',
    groundTruth: {
      kind: 'comparison_chart',
      units: ['hours', 'hour', 'h'],
      validNumbers: [2022, 20, 35, 55, 70, 7, 16, 3, 10, 6, 4, 15, 5, 0],
      keyEntities: ['tv', 'reading', 'exercising', 'social media'],
      factsSummary:
        'Aged 20–35 vs 55–70 (hrs/wk): TV 7 vs 16; Reading 3 vs 10; Exercising 6 vs 4; Social Media 15 vs 4.'
    },
    visualHtml: `<svg viewBox="0 0 560 224" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="224" rx="6" fill="#FFFFFF"/>
      <g stroke="#E5E7EB" stroke-width="1">
        <line x1="50" y1="36" x2="526" y2="36"/><line x1="50" y1="73" x2="526" y2="73"/>
        <line x1="50" y1="110" x2="526" y2="110"/><line x1="50" y1="147" x2="526" y2="147"/><line x1="50" y1="184" x2="526" y2="184"/>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="end">
        <text x="42" y="40">20h</text><text x="42" y="77">15h</text><text x="42" y="114">10h</text><text x="42" y="151">5h</text><text x="42" y="188">0h</text>
      </g>
      <rect x="78" y="132" width="28" height="52" fill="#1D4ED8" rx="2"/>
      <rect x="110" y="66" width="28" height="118" fill="#94A3B8" rx="2"/>
      <text x="92" y="126" fill="#1E3A8A" font-size="10" font-weight="600" text-anchor="middle">7h</text>
      <text x="124" y="60" fill="#475569" font-size="10" font-weight="600" text-anchor="middle">16h</text>

      <rect x="196" y="162" width="28" height="22" fill="#1D4ED8" rx="2"/>
      <rect x="228" y="110" width="28" height="74" fill="#94A3B8" rx="2"/>
      <text x="210" y="156" fill="#1E3A8A" font-size="10" font-weight="600" text-anchor="middle">3h</text>
      <text x="242" y="104" fill="#475569" font-size="10" font-weight="600" text-anchor="middle">10h</text>

      <rect x="314" y="140" width="28" height="44" fill="#1D4ED8" rx="2"/>
      <rect x="346" y="154" width="28" height="30" fill="#94A3B8" rx="2"/>
      <text x="328" y="134" fill="#1E3A8A" font-size="10" font-weight="600" text-anchor="middle">6h</text>
      <text x="360" y="148" fill="#475569" font-size="10" font-weight="600" text-anchor="middle">4h</text>

      <rect x="432" y="73" width="28" height="111" fill="#1D4ED8" rx="2"/>
      <rect x="464" y="154" width="28" height="30" fill="#94A3B8" rx="2"/>
      <text x="446" y="67" fill="#1E3A8A" font-size="10" font-weight="600" text-anchor="middle">15h</text>
      <text x="478" y="148" fill="#475569" font-size="10" font-weight="600" text-anchor="middle">4h</text>

      <g fill="#374151" font-size="11" text-anchor="middle">
        <text x="108" y="204">Watching TV</text><text x="226" y="204">Reading</text>
        <text x="344" y="204">Exercising</text><text x="462" y="204">Social Media</text>
      </g>
      <g font-size="11" fill="#374151">
        <rect x="172" y="10" width="10" height="10" fill="#1D4ED8" rx="2"/><text x="188" y="19">Aged 20–35</text>
        <rect x="308" y="10" width="10" height="10" fill="#94A3B8" rx="2"/><text x="324" y="19">Aged 55–70</text>
      </g>
    </svg>`
  },
  {
    id: 't1_bar_transport',
    subType: 'bar_chart',
    subTypeLabel: 'Bar Chart',
    title: 'Phương tiện đi làm tại 3 thành phố lớn (2020)',
    prompt:
      'The bar chart shows the percentage of commuters using cars, public transit, and bicycles in three cities (London, Tokyo, and Amsterdam) in 2020. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Commuter Transport Modes by City (%, 2020)',
    groundTruth: {
      kind: 'comparison_chart',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [2020, 38, 52, 10, 18, 70, 12, 22, 30, 48, 75, 50, 25, 0],
      keyEntities: ['london', 'tokyo', 'amsterdam', 'car', 'public transit', 'bicycle'],
      factsSummary:
        'London: Car 38%, Transit 52%, Bike 10%. Tokyo: Car 18%, Transit 70%, Bike 12%. Amsterdam: Car 22%, Transit 30%, Bike 48%.'
    },
    visualHtml: `<svg viewBox="0 0 560 218" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="218" rx="6" fill="#FFFFFF"/>
      <g stroke="#E5E7EB" stroke-width="1">
        <line x1="50" y1="36" x2="524" y2="36"/><line x1="50" y1="84" x2="524" y2="84"/>
        <line x1="50" y1="132" x2="524" y2="132"/><line x1="50" y1="180" x2="524" y2="180"/>
      </g>
      <g fill="#6B7280" font-size="11" text-anchor="end">
        <text x="43" y="40">75%</text><text x="43" y="88">50%</text><text x="43" y="136">25%</text><text x="43" y="184">0%</text>
      </g>
      <rect x="86" y="107" width="26" height="73" fill="#B91C1C" rx="2"/>
      <rect x="116" y="80" width="26" height="100" fill="#1D4ED8" rx="2"/>
      <rect x="146" y="161" width="26" height="19" fill="#0F766E" rx="2"/>

      <rect x="242" y="145" width="26" height="35" fill="#B91C1C" rx="2"/>
      <rect x="272" y="46" width="26" height="134" fill="#1D4ED8" rx="2"/>
      <rect x="302" y="157" width="26" height="23" fill="#0F766E" rx="2"/>

      <rect x="398" y="138" width="26" height="42" fill="#B91C1C" rx="2"/>
      <rect x="428" y="122" width="26" height="58" fill="#1D4ED8" rx="2"/>
      <rect x="458" y="88" width="26" height="92" fill="#0F766E" rx="2"/>

      <g fill="#374151" font-size="11" text-anchor="middle">
        <text x="129" y="200">London (38 / 52 / 10)</text>
        <text x="285" y="200">Tokyo (18 / 70 / 12)</text>
        <text x="441" y="200">Amsterdam (22 / 30 / 48)</text>
      </g>
      <g font-size="11" fill="#374151">
        <rect x="132" y="10" width="10" height="10" fill="#B91C1C" rx="2"/><text x="148" y="19">Car</text>
        <rect x="218" y="10" width="10" height="10" fill="#1D4ED8" rx="2"/><text x="234" y="19">Public Transit</text>
        <rect x="352" y="10" width="10" height="10" fill="#0F766E" rx="2"/><text x="368" y="19">Bicycle</text>
      </g>
    </svg>`
  },

  // 3. PIE CHART
  {
    id: 't1_pie_electricity',
    subType: 'pie_chart',
    subTypeLabel: 'Pie Chart',
    title: 'Cơ cấu nguồn phát điện tại Đức (2000 vs 2020)',
    prompt:
      'The two pie charts compare the proportions of electricity generated from different sources (Coal, Natural Gas, Nuclear, and Renewables) in Germany in 2000 and 2020. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Electricity Production by Source: 2000 vs 2020',
    groundTruth: {
      kind: 'comparison_chart',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [2000, 2020, 50, 25, 30, 12, 18, 8, 45, 37, 6],
      keyEntities: ['coal', 'nuclear', 'gas', 'renewable'],
      factsSummary:
        '2000 → 2020: Coal 50% → 25%; Nuclear 30% → 12%; Natural Gas 12% → 18%; Renewables 8% → 45%.'
    },
    visualHtml: `<svg viewBox="0 0 560 218" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="218" rx="6" fill="#FFFFFF"/>
      <text x="155" y="24" fill="#111827" font-size="12" font-weight="600" text-anchor="middle">2000</text>
      <circle cx="155" cy="112" r="62" fill="none" stroke="#B91C1C" stroke-width="40" stroke-dasharray="194.8 389.6" transform="rotate(-90 155 112)"/>
      <circle cx="155" cy="112" r="62" fill="none" stroke="#64748B" stroke-width="40" stroke-dasharray="116.9 389.6" stroke-dashoffset="-194.8" transform="rotate(-90 155 112)"/>
      <circle cx="155" cy="112" r="62" fill="none" stroke="#1D4ED8" stroke-width="40" stroke-dasharray="46.7 389.6" stroke-dashoffset="-311.7" transform="rotate(-90 155 112)"/>
      <circle cx="155" cy="112" r="62" fill="none" stroke="#0F766E" stroke-width="40" stroke-dasharray="31.2 389.6" stroke-dashoffset="-358.4" transform="rotate(-90 155 112)"/>
      <circle cx="155" cy="112" r="30" fill="#FFFFFF"/>
      <text x="155" y="116" fill="#4B5563" font-size="11" font-weight="600" text-anchor="middle">2000</text>

      <text x="395" y="24" fill="#111827" font-size="12" font-weight="600" text-anchor="middle">2020</text>
      <circle cx="395" cy="112" r="62" fill="none" stroke="#0F766E" stroke-width="40" stroke-dasharray="175.3 389.6" transform="rotate(-90 395 112)"/>
      <circle cx="395" cy="112" r="62" fill="none" stroke="#B91C1C" stroke-width="40" stroke-dasharray="97.4 389.6" stroke-dashoffset="-175.3" transform="rotate(-90 395 112)"/>
      <circle cx="395" cy="112" r="62" fill="none" stroke="#1D4ED8" stroke-width="40" stroke-dasharray="70.1 389.6" stroke-dashoffset="-272.7" transform="rotate(-90 395 112)"/>
      <circle cx="395" cy="112" r="62" fill="none" stroke="#64748B" stroke-width="40" stroke-dasharray="46.8 389.6" stroke-dashoffset="-342.8" transform="rotate(-90 395 112)"/>
      <circle cx="395" cy="112" r="30" fill="#FFFFFF"/>
      <text x="395" y="116" fill="#4B5563" font-size="11" font-weight="600" text-anchor="middle">2020</text>

      <g font-size="11" fill="#374151">
        <rect x="34" y="194" width="10" height="10" rx="2" fill="#B91C1C"/><text x="49" y="203">Coal (50% → 25%)</text>
        <rect x="166" y="194" width="10" height="10" rx="2" fill="#64748B"/><text x="181" y="203">Nuclear (30% → 12%)</text>
        <rect x="312" y="194" width="10" height="10" rx="2" fill="#1D4ED8"/><text x="327" y="203">Gas (12% → 18%)</text>
        <rect x="428" y="194" width="10" height="10" rx="2" fill="#0F766E"/><text x="443" y="203">Renewables (8% → 45%)</text>
      </g>
    </svg>`
  },

  // 4. TABLE
  {
    id: 't1_table_railways',
    subType: 'table',
    subTypeLabel: 'Table',
    title: 'Hệ thống tàu điện ngầm tại 6 thành phố lớn',
    prompt:
      'The table below gives information about the underground railway systems in six major cities (London, Paris, Tokyo, Washington DC, Kyoto, and Los Angeles). Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Underground Railway Systems Comparison',
    groundTruth: {
      kind: 'table',
      units: ['km', 'kilometre', 'kilometer', 'million', 'millions'],
      validNumbers: [1863, 1900, 1927, 1976, 1981, 2001, 394, 199, 155, 126, 11, 28, 775, 1191, 1927, 144, 45, 50],
      keyEntities: ['london', 'paris', 'tokyo', 'washington', 'kyoto', 'los angeles'],
      factsSummary:
        'London (1863, 394 km, 775M), Paris (1900, 199 km, 1,191M), Tokyo (1927, 155 km, 1,927M), Washington DC (1976, 126 km, 144M), Kyoto (1981, 11 km, 45M), Los Angeles (2001, 28 km, 50M).'
    },
    visualHtml: `<table class="t1-data-table">
      <thead>
        <tr><th>City</th><th>Date Opened</th><th>Route Length</th><th>Passengers / Year (M)</th></tr>
      </thead>
      <tbody>
        <tr><td>London</td><td>1863</td><td>394 km</td><td>775</td></tr>
        <tr><td>Paris</td><td>1900</td><td>199 km</td><td>1,191</td></tr>
        <tr><td>Tokyo</td><td>1927</td><td>155 km</td><td>1,927</td></tr>
        <tr><td>Washington DC</td><td>1976</td><td>126 km</td><td>144</td></tr>
        <tr><td>Kyoto</td><td>1981</td><td>11 km</td><td>45</td></tr>
        <tr><td>Los Angeles</td><td>2001</td><td>28 km</td><td>50</td></tr>
      </tbody>
    </table>`
  },
  {
    id: 't1_table_spending',
    subType: 'table',
    subTypeLabel: 'Table',
    title: 'Chi tiêu hộ gia đình tại 4 quốc gia (2019)',
    prompt:
      'The table illustrates the percentage of household expenditure allocated to three main categories (Food/Drinks/Tobacco, Clothing/Footwear, and Leisure/Education) across four countries in 2019. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Household Expenditure Distribution (%, 2019)',
    groundTruth: {
      kind: 'table',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [2019, 28.9, 6.4, 2.2, 16.3, 9.0, 9, 3.2, 18.8, 6.5, 1.9, 32.1, 6.6, 4.3],
      keyEntities: ['ireland', 'italy', 'spain', 'turkey', 'food', 'clothing', 'leisure'],
      factsSummary:
        'Ireland (28.9% / 6.4% / 2.2%), Italy (16.3% / 9.0% / 3.2%), Spain (18.8% / 6.5% / 1.9%), Turkey (32.1% / 6.6% / 4.3%).'
    },
    visualHtml: `<table class="t1-data-table">
      <thead>
        <tr><th>Country</th><th>Food / Drinks / Tobacco</th><th>Clothing / Footwear</th><th>Leisure / Education</th></tr>
      </thead>
      <tbody>
        <tr><td>Ireland</td><td>28.9%</td><td>6.4%</td><td>2.2%</td></tr>
        <tr><td>Italy</td><td>16.3%</td><td>9.0%</td><td>3.2%</td></tr>
        <tr><td>Spain</td><td>18.8%</td><td>6.5%</td><td>1.9%</td></tr>
        <tr><td>Turkey</td><td>32.1%</td><td>6.6%</td><td>4.3%</td></tr>
      </tbody>
    </table>`
  },

  // 5. MIXED CHARTS
  {
    id: 't1_mixed_degradation',
    subType: 'mixed',
    subTypeLabel: 'Mixed Charts',
    title: 'Thoái hóa đất nông nghiệp toàn cầu (Pie + Table)',
    prompt:
      'The pie chart shows the primary causes of agricultural land degradation worldwide, while the table shows how these causes affected three regions during the 1990s. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Causes of Worldwide Land Degradation & Regional Impact (1990s)',
    groundTruth: {
      kind: 'mixed',
      units: ['%', 'percent', 'percentage'],
      validNumbers: [1990, 35, 30, 28, 7, 0.2, 3.3, 1.5, 5, 9.8, 7.7, 5.5, 23, 1.7, 0, 11.3, 13],
      keyEntities: ['over-grazing', 'deforestation', 'over-cultivation', 'north america', 'europe', 'oceania'],
      factsSummary:
        'Global: Over-grazing 35%, Deforestation 30%, Over-cultivation 28%, Other 7%. Regions: Europe 23% total, Oceania 13% total (11.3% grazing), North America 5% total.'
    },
    visualHtml: `<div class="t1-mixed-grid">
      <svg viewBox="0 0 245 162" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
        <rect x="0" y="0" width="245" height="162" rx="6" fill="#FFFFFF"/>
        <text x="122" y="18" fill="#111827" font-size="11" font-weight="600" text-anchor="middle">Global Causes (%)</text>
        <circle cx="68" cy="88" r="40" fill="none" stroke="#B45309" stroke-width="26" stroke-dasharray="88.0 251.3" transform="rotate(-90 68 88)"/>
        <circle cx="68" cy="88" r="40" fill="none" stroke="#B91C1C" stroke-width="26" stroke-dasharray="75.4 251.3" stroke-dashoffset="-88.0" transform="rotate(-90 68 88)"/>
        <circle cx="68" cy="88" r="40" fill="none" stroke="#1D4ED8" stroke-width="26" stroke-dasharray="70.4 251.3" stroke-dashoffset="-163.4" transform="rotate(-90 68 88)"/>
        <circle cx="68" cy="88" r="40" fill="none" stroke="#94A3B8" stroke-width="26" stroke-dasharray="17.5 251.3" stroke-dashoffset="-233.8" transform="rotate(-90 68 88)"/>
        <g font-size="10" fill="#374151">
          <rect x="128" y="45" width="8" height="8" rx="1.5" fill="#B45309"/><text x="141" y="53">Over-grazing 35%</text>
          <rect x="128" y="68" width="8" height="8" rx="1.5" fill="#B91C1C"/><text x="141" y="76">Deforestation 30%</text>
          <rect x="128" y="91" width="8" height="8" rx="1.5" fill="#1D4ED8"/><text x="141" y="99">Over-cultivation 28%</text>
          <rect x="128" y="114" width="8" height="8" rx="1.5" fill="#94A3B8"/><text x="141" y="122">Other 7%</text>
        </g>
      </svg>
      <table class="t1-data-table">
        <thead><tr><th>Region</th><th>Deforest.</th><th>Cultiv.</th><th>Grazing</th><th>Total</th></tr></thead>
        <tbody>
          <tr><td>North America</td><td>0.2%</td><td>3.3%</td><td>1.5%</td><td><strong>5%</strong></td></tr>
          <tr><td>Europe</td><td>9.8%</td><td>7.7%</td><td>5.5%</td><td><strong>23%</strong></td></tr>
          <tr><td>Oceania</td><td>1.7%</td><td>0%</td><td>11.3%</td><td><strong>13%</strong></td></tr>
        </tbody>
      </table>
    </div>`
  },

  // 6. MAP
  {
    id: 't1_map_town',
    subType: 'map',
    subTypeLabel: 'Map',
    title: 'Quy hoạch lại thị trấn Lakeside (2000 vs Hiện tại)',
    prompt:
      'The two maps below show the changes in Lakeside Town between 2000 and the present day. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Lakeside Town: 2000 vs Present Day',
    groundTruth: {
      kind: 'map',
      units: [],
      validNumbers: [2000],
      keyEntities: ['woodland', 'park', 'farmland', 'apartments', 'cottages', 'shopping mall', 'school', 'university', 'port', 'marina', 'river', 'bridge'],
      factsSummary:
        '2000 → Present: Woodland → Public Park; Farmland → Apartments; Cottages → Shopping Mall; Primary School → University Campus; Old Fishing Port → Tourist Marina; new Bridge built over River.'
    },
    visualHtml: `<svg viewBox="0 0 560 218" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="218" rx="6" fill="#FFFFFF"/>
      <rect x="14" y="28" width="250" height="176" rx="6" fill="#F9FAFB" stroke="#D1D5DB"/>
      <text x="139" y="19" fill="#111827" font-size="12" font-weight="600" text-anchor="middle">2000</text>
      <path d="M 14 140 Q 139 120 264 145" fill="none" stroke="#BFDBFE" stroke-width="11"/>
      <text x="139" y="142" fill="#1E40AF" font-size="9" font-weight="600" text-anchor="middle">River</text>
      <rect x="26" y="40" width="84" height="42" rx="4" fill="#DCFCE7" stroke="#86EFAC"/><text x="68" y="65" fill="#166534" font-size="10" font-weight="600" text-anchor="middle">Woodland</text>
      <rect x="128" y="40" width="120" height="42" rx="4" fill="#FEF3C7" stroke="#FCD34D"/><text x="188" y="65" fill="#92400E" font-size="10" font-weight="600" text-anchor="middle">Farmland</text>
      <rect x="28" y="95" width="82" height="26" rx="3" fill="#F3F4F6" stroke="#D1D5DB"/><text x="69" y="112" fill="#374151" font-size="9" text-anchor="middle">Cottages</text>
      <rect x="150" y="95" width="96" height="26" rx="3" fill="#F3F4F6" stroke="#D1D5DB"/><text x="198" y="112" fill="#374151" font-size="9" text-anchor="middle">Primary School</text>
      <rect x="84" y="160" width="112" height="30" rx="3" fill="#FEE2E2" stroke="#FCA5A5"/><text x="140" y="179" fill="#991B1B" font-size="10" font-weight="600" text-anchor="middle">Old Fishing Port</text>

      <text x="280" y="120" fill="#6B7280" font-size="16" font-weight="600" text-anchor="middle">→</text>

      <rect x="296" y="28" width="250" height="176" rx="6" fill="#F9FAFB" stroke="#D1D5DB"/>
      <text x="421" y="19" fill="#111827" font-size="12" font-weight="600" text-anchor="middle">Present Day</text>
      <path d="M 296 140 Q 421 120 546 145" fill="none" stroke="#BFDBFE" stroke-width="11"/>
      <rect x="406" y="121" width="30" height="28" rx="2" fill="#E5E7EB" stroke="#9CA3AF"/>
      <text x="421" y="138" fill="#111827" font-size="8" font-weight="600" text-anchor="middle">Bridge</text>
      <rect x="308" y="40" width="84" height="42" rx="4" fill="#DCFCE7" stroke="#86EFAC"/><text x="350" y="65" fill="#166534" font-size="10" font-weight="600" text-anchor="middle">Public Park</text>
      <rect x="410" y="40" width="120" height="42" rx="4" fill="#DBEAFE" stroke="#93C5FD"/><text x="470" y="65" fill="#1E40AF" font-size="10" font-weight="600" text-anchor="middle">Apartments</text>
      <rect x="310" y="95" width="86" height="26" rx="3" fill="#F3F4F6" stroke="#9CA3AF"/><text x="353" y="112" fill="#111827" font-size="9" text-anchor="middle">Shopping Mall</text>
      <rect x="428" y="95" width="104" height="26" rx="3" fill="#F3F4F6" stroke="#9CA3AF"/><text x="480" y="112" fill="#111827" font-size="9" text-anchor="middle">University Campus</text>
      <rect x="362" y="160" width="118" height="30" rx="3" fill="#E0F2FE" stroke="#7DD3FC"/><text x="421" y="179" fill="#075985" font-size="10" font-weight="600" text-anchor="middle">Tourist Marina</text>
    </svg>`
  },

  // 7. PROCESS
  {
    id: 't1_process_recycling',
    subType: 'process',
    subTypeLabel: 'Process',
    title: 'Quy trình tái chế chai thủy tinh (6 bước)',
    prompt:
      'The diagram below shows the process of recycling used glass bottles into new products. Summarize the information by selecting and reporting the main features, and make comparisons where relevant.',
    visualTitle: 'Glass Bottle Recycling Process (6 Stages)',
    groundTruth: {
      kind: 'process',
      units: ['degrees', 'celsius', '°c', 'stages', 'steps'],
      validNumbers: [6, 1500],
      keyEntities: ['collection', 'cleaning', 'sorting', 'crushing', 'cullet', 'melting', 'furnace', 'moulding', 'refilling', 'supermarkets'],
      factsSummary:
        '6 stages: 1. Collection → 2. Cleaning & Sorting by color → 3. Crushing into cullet → 4. Melting in 1,500°C furnace → 5. Moulding into new bottles → 6. Refilling & Retail.'
    },
    visualHtml: `<svg viewBox="0 0 560 198" class="t1-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="560" height="198" rx="6" fill="#FFFFFF"/>
      <g fill="#F9FAFB" stroke="#D1D5DB" stroke-width="1.2">
        <rect x="18" y="24" width="148" height="54" rx="6"/>
        <rect x="206" y="24" width="148" height="54" rx="6"/>
        <rect x="394" y="24" width="148" height="54" rx="6"/>
        <rect x="394" y="118" width="148" height="54" rx="6"/>
        <rect x="206" y="118" width="148" height="54" rx="6"/>
        <rect x="18" y="118" width="148" height="54" rx="6"/>
      </g>
      <g font-size="11" text-anchor="middle">
        <text x="92" y="46" font-weight="600" fill="#1D4ED8">1. Collection</text>
        <text x="92" y="63" fill="#4B5563">Used bottles gathered</text>

        <text x="280" y="46" font-weight="600" fill="#1D4ED8">2. Cleaning &amp; Sorting</text>
        <text x="280" y="63" fill="#4B5563">Sorted by color &amp; washed</text>

        <text x="468" y="46" font-weight="600" fill="#1D4ED8">3. Crushing</text>
        <text x="468" y="63" fill="#4B5563">Crushed into glass cullet</text>

        <text x="468" y="140" font-weight="600" fill="#0F766E">4. Melting (1,500°C)</text>
        <text x="468" y="157" fill="#4B5563">Heated in furnace</text>

        <text x="280" y="140" font-weight="600" fill="#0F766E">5. Moulding</text>
        <text x="280" y="157" fill="#4B5563">Shaped into new bottles</text>

        <text x="92" y="140" font-weight="600" fill="#0F766E">6. Refilling &amp; Retail</text>
        <text x="92" y="157" fill="#4B5563">Filled &amp; sold in stores</text>
      </g>
      <g fill="#6B7280" font-size="15" font-weight="600" text-anchor="middle">
        <text x="186" y="56">→</text>
        <text x="374" y="56">→</text>
        <text x="468" y="103">↓</text>
        <text x="374" y="150">←</text>
        <text x="186" y="150">←</text>
      </g>
    </svg>`
  }
];

const TASK2_PROMPTS = [
  {
    id: 't2_social_media',
    questionType: 'Problem & Solution',
    title: 'Mạng xã hội và thói quen của giới trẻ',
    prompt:
      'Nowadays, many people spend too much time on social media. What are the problems of this trend, and how can it be solved?'
  },
  {
    id: 't2_remote_work',
    questionType: 'Advantages & Disadvantages',
    title: 'Làm việc từ xa (Remote work)',
    prompt:
      'Many companies now allow employees to work from home. Do the advantages of remote work outweigh the disadvantages?'
  },
  {
    id: 't2_young_responsibility',
    questionType: 'Opinion (Agree/Disagree)',
    title: 'Trách nhiệm của thế hệ trẻ',
    prompt:
      'Some people believe that young people today are less responsible than previous generations. To what extent do you agree or disagree?'
  },
  {
    id: 't2_ai_workplace',
    questionType: 'Discussion (Both Views)',
    title: 'Trí tuệ nhân tạo tại nơi làm việc',
    prompt:
      'Some people believe artificial intelligence will improve productivity and create better jobs, while others worry it will cause widespread unemployment. Discuss both views and give your own opinion.'
  },
  {
    id: 't2_urban_transport',
    questionType: 'Cause & Solution',
    title: 'Ùn tắc giao thông đô thị',
    prompt:
      'Traffic congestion is becoming a major challenge in many large cities. What are the main causes of this problem, and what measures can governments take to address it?'
  },
  {
    id: 't2_online_education',
    questionType: 'Two-Part Question',
    title: 'Giáo dục trực tuyến và lớp học truyền thống',
    prompt:
      'More universities are offering degree courses online instead of in physical classrooms. Why is this happening, and is it a positive or negative development overall?'
  }
];

function getTask1Prompts(subType = 'all') {
  if (!subType || subType === 'all') return TASK1_PROMPTS;
  return TASK1_PROMPTS.filter((p) => p.subType === subType);
}

function findTask1PromptByIdOrText(promptId, promptText) {
  if (promptId) {
    const byId = TASK1_PROMPTS.find((p) => p.id === promptId);
    if (byId) return byId;
  }
  if (promptText) {
    const clean = String(promptText).trim().toLowerCase();
    const byText = TASK1_PROMPTS.find((p) => p.prompt.toLowerCase() === clean);
    if (byText) return byText;
  }
  return null;
}

return {
  TASK1_TYPES,
  TASK1_PROMPTS,
  TASK2_PROMPTS,
  getTask1Prompts,
  findTask1PromptByIdOrText
};
});

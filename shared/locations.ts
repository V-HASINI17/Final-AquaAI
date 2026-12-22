export interface DistrictInfo {
  id: string;
  nameEn: string;
  nameTe: string;
  hqEn: string;
  hqTe: string;
  lat: number;
  lng: number;
  sampleLocalities: Array<{ nameEn: string; nameTe: string; lat: number; lng: number }>;
}

export interface StateInfo {
  code: string;
  nameEn: string;
  nameTe: string;
}

export const LOCATION_DATA_SOURCE = {
  sourceEn:
    'Andhra Pradesh 28 districts verified against AP Revenue (Lands-IV) notifications (including Polavaram G.O. MS. No. 517 & Markapuram G.O. MS. No. 524, effective Dec 31, 2025) and AP S3WaaS portal structure.',
  sourceTe:
    'ఆంధ్రప్రదేశ్ 28 జిల్లాల జాబితా రాష్ట్ర ప్రభుత్వ అధికారిక గెజిట్ నోటిఫికేషన్‌లు (పోలవరం G.O. MS. No. 517 & మార్కాపురం G.O. MS. No. 524, 31 డిసెంబర్ 2025 నుండి అమలు) ఆధారంగా సరిచూడబడింది.',
  verifiedDate: '2026-12-20',
};

export const INDIAN_STATES: StateInfo[] = [
  { code: 'AP', nameEn: 'Andhra Pradesh', nameTe: 'ఆంధ్రప్రదేశ్' },
  { code: 'TG', nameEn: 'Telangana', nameTe: 'తెలంగాణ' },
  { code: 'TN', nameEn: 'Tamil Nadu', nameTe: 'తమిళనాడు' },
  { code: 'KA', nameEn: 'Karnataka', nameTe: 'కర్ణాటక' },
  { code: 'KL', nameEn: 'Kerala', nameTe: 'కేరళ' },
  { code: 'OD', nameEn: 'Odisha', nameTe: 'ఒడిశా' },
  { code: 'WB', nameEn: 'West Bengal', nameTe: 'పశ్చిమ బెంగాల్' },
  { code: 'GJ', nameEn: 'Gujarat', nameTe: 'గుజరాత్' },
  { code: 'MH', nameEn: 'Maharashtra', nameTe: 'మహారాష్ట్ర' },
  { code: 'GA', nameEn: 'Goa', nameTe: 'గోవా' },
  { code: 'PY', nameEn: 'Puducherry', nameTe: 'పుదుచ్చేరి' },
  { code: 'AS', nameEn: 'Assam', nameTe: 'అస్సాం' },
  { code: 'BR', nameEn: 'Bihar', nameTe: 'బీహార్' },
  { code: 'CG', nameEn: 'Chhattisgarh', nameTe: 'ఛత్తీస్‌గఢ్' },
  { code: 'HR', nameEn: 'Haryana', nameTe: 'హర్యానా' },
  { code: 'HP', nameEn: 'Himachal Pradesh', nameTe: 'హిమాచల్ ప్రదేశ్' },
  { code: 'JH', nameEn: 'Jharkhand', nameTe: 'జార్ఖండ్' },
  { code: 'MP', nameEn: 'Madhya Pradesh', nameTe: 'మధ్యప్రదేశ్' },
  { code: 'MN', nameEn: 'Manipur', nameTe: 'మణిపూర్' },
  { code: 'ML', nameEn: 'Meghalaya', nameTe: 'మేఘాలయ' },
  { code: 'MZ', nameEn: 'Mizoram', nameTe: 'మిజోరం' },
  { code: 'NL', nameEn: 'Nagaland', nameTe: 'నాగాలాండ్' },
  { code: 'PB', nameEn: 'Punjab', nameTe: 'పంజాబ్' },
  { code: 'RJ', nameEn: 'Rajasthan', nameTe: 'రాజస్థాన్' },
  { code: 'SK', nameEn: 'Sikkim', nameTe: 'సిక్కిం' },
  { code: 'TR', nameEn: 'Tripura', nameTe: 'త్రిపుర' },
  { code: 'UP', nameEn: 'Uttar Pradesh', nameTe: 'ఉత్తరప్రదేశ్' },
  { code: 'UK', nameEn: 'Uttarakhand', nameTe: 'ఉత్తరాఖండ్' },
  { code: 'AR', nameEn: 'Arunachal Pradesh', nameTe: 'అరుణాచల్ ప్రదేశ్' },
  { code: 'AN', nameEn: 'Andaman and Nicobar Islands', nameTe: 'అండమాన్ మరియు నికోబార్ దీవులు' },
  { code: 'CH', nameEn: 'Chandigarh', nameTe: 'చండీగఢ్' },
  { code: 'DN', nameEn: 'Dadra & Nagar Haveli and Daman & Diu', nameTe: 'దాద్రా & నగర్ హవేలీ మరియు డామన్ & డయ్యూ' },
  { code: 'DL', nameEn: 'Delhi', nameTe: 'ఢిల్లీ' },
  { code: 'JK', nameEn: 'Jammu and Kashmir', nameTe: 'జమ్మూ మరియు కాశ్మీర్' },
  { code: 'LA', nameEn: 'Ladakh', nameTe: 'లడఖ్' },
  { code: 'LD', nameEn: 'Lakshadweep', nameTe: 'లక్షద్వీప్' },
];

// Official 28 Districts of Andhra Pradesh (verified Dec 2026)
export const AP_DISTRICTS: DistrictInfo[] = [
  {
    id: 'alluri-sitharama-raju',
    nameEn: 'Alluri Sitharama Raju',
    nameTe: 'అల్లూరి సీతారామరాజు',
    hqEn: 'Paderu',
    hqTe: 'పాడేరు',
    lat: 18.0811,
    lng: 82.6601,
    sampleLocalities: [
      { nameEn: 'Paderu', nameTe: 'పాడేరు', lat: 18.0811, lng: 82.6601 },
      { nameEn: 'Araku Valley', nameTe: 'అరకు లోయ', lat: 18.3273, lng: 82.8775 },
    ],
  },
  {
    id: 'anakapalli',
    nameEn: 'Anakapalli',
    nameTe: 'అనకాపల్లి',
    hqEn: 'Anakapalli',
    hqTe: 'అనకాపల్లి',
    lat: 17.6913,
    lng: 83.0039,
    sampleLocalities: [
      { nameEn: 'Anakapalli', nameTe: 'అనకాపల్లి', lat: 17.6913, lng: 83.0039 },
      { nameEn: 'Narsipatnam', nameTe: 'నర్సీపట్నం', lat: 17.6667, lng: 82.6167 },
    ],
  },
  {
    id: 'ananthapuramu',
    nameEn: 'Ananthapuramu',
    nameTe: 'అనంతపురం',
    hqEn: 'Ananthapuramu',
    hqTe: 'అనంతపురం',
    lat: 14.6819,
    lng: 77.6006,
    sampleLocalities: [
      { nameEn: 'Ananthapuramu', nameTe: 'అనంతపురం', lat: 14.6819, lng: 77.6006 },
      { nameEn: 'Guntakal', nameTe: 'గుంతకల్', lat: 15.1667, lng: 77.3833 },
    ],
  },
  {
    id: 'annamayya',
    nameEn: 'Annamayya',
    nameTe: 'అన్నమయ్య',
    hqEn: 'Rayachoti',
    hqTe: 'రాయచోటి',
    lat: 14.0581,
    lng: 78.7501,
    sampleLocalities: [
      { nameEn: 'Rayachoti', nameTe: 'రాయచోటి', lat: 14.0581, lng: 78.7501 },
      { nameEn: 'Madanapalle', nameTe: 'మదనపల్లె', lat: 13.5503, lng: 78.5029 },
    ],
  },
  {
    id: 'bapatla',
    nameEn: 'Bapatla',
    nameTe: 'బాపట్ల',
    hqEn: 'Bapatla',
    hqTe: 'బాపట్ల',
    lat: 15.9044,
    lng: 80.4675,
    sampleLocalities: [
      { nameEn: 'Bapatla', nameTe: 'బాపట్ల', lat: 15.9044, lng: 80.4675 },
      { nameEn: 'Chirala', nameTe: 'చీరాల', lat: 15.8238, lng: 80.3522 },
      { nameEn: 'Repalle', nameTe: 'రేపల్లె', lat: 16.0176, lng: 80.8299 },
    ],
  },
  {
    id: 'chittoor',
    nameEn: 'Chittoor',
    nameTe: 'చిత్తూరు',
    hqEn: 'Chittoor',
    hqTe: 'చిత్తూరు',
    lat: 13.2172,
    lng: 79.1003,
    sampleLocalities: [
      { nameEn: 'Chittoor', nameTe: 'చిత్తూరు', lat: 13.2172, lng: 79.1003 },
      { nameEn: 'Palamaner', nameTe: 'పలమనేరు', lat: 13.2000, lng: 78.7500 },
    ],
  },
  {
    id: 'dr-br-ambedkar-konaseema',
    nameEn: 'Dr. B.R. Ambedkar Konaseema',
    nameTe: 'డా. బి.ఆర్. అంబేద్కర్ కోనసీమ',
    hqEn: 'Amalapuram',
    hqTe: 'అమలాపురం',
    lat: 16.5787,
    lng: 82.0061,
    sampleLocalities: [
      { nameEn: 'Amalapuram', nameTe: 'అమలాపురం', lat: 16.5787, lng: 82.0061 },
      { nameEn: 'Razole', nameTe: 'రాజోలు', lat: 16.4734, lng: 81.8388 },
      { nameEn: 'Mummidivaram', nameTe: 'ముమ్మిడివరం', lat: 16.6476, lng: 82.1132 },
    ],
  },
  {
    id: 'east-godavari',
    nameEn: 'East Godavari',
    nameTe: 'తూర్పు గోదావరి',
    hqEn: 'Rajamahendravaram',
    hqTe: 'రాజమహేంద్రవరం',
    lat: 17.0005,
    lng: 81.8040,
    sampleLocalities: [
      { nameEn: 'Rajamahendravaram', nameTe: 'రాజమహేంద్రవరం', lat: 17.0005, lng: 81.8040 },
      { nameEn: 'Kovvur', nameTe: 'కొవ్వూరు', lat: 17.0167, lng: 81.7333 },
    ],
  },
  {
    id: 'eluru',
    nameEn: 'Eluru',
    nameTe: 'ఏలూరు',
    hqEn: 'Eluru',
    hqTe: 'ఏలూరు',
    lat: 16.7107,
    lng: 81.0952,
    sampleLocalities: [
      { nameEn: 'Eluru', nameTe: 'ఏలూరు', lat: 16.7107, lng: 81.0952 },
      { nameEn: 'Kaikaluru', nameTe: 'కైకలూరు', lat: 16.5553, lng: 81.2134 },
      { nameEn: 'Kalidindi', nameTe: 'కలిదిండి', lat: 16.5125, lng: 81.2981 },
    ],
  },
  {
    id: 'guntur',
    nameEn: 'Guntur',
    nameTe: 'గుంటూరు',
    hqEn: 'Guntur',
    hqTe: 'గుంటూరు',
    lat: 16.3067,
    lng: 80.4365,
    sampleLocalities: [
      { nameEn: 'Guntur', nameTe: 'గుంటూరు', lat: 16.3067, lng: 80.4365 },
      { nameEn: 'Tenali', nameTe: 'తెనాలి', lat: 16.2428, lng: 80.6400 },
    ],
  },
  {
    id: 'kakinada',
    nameEn: 'Kakinada',
    nameTe: 'కాకినాడ',
    hqEn: 'Kakinada',
    hqTe: 'కాకినాడ',
    lat: 16.9891,
    lng: 82.2475,
    sampleLocalities: [
      { nameEn: 'Kakinada', nameTe: 'కాకినాడ', lat: 16.9891, lng: 82.2475 },
      { nameEn: 'Tuni', nameTe: 'తుని', lat: 17.3587, lng: 82.5484 },
      { nameEn: 'Tallarevu', nameTe: 'తాళ్ళరేవు', lat: 16.7438, lng: 82.2269 },
    ],
  },
  {
    id: 'krishna',
    nameEn: 'Krishna',
    nameTe: 'కృష్ణా',
    hqEn: 'Machilipatnam',
    hqTe: 'మచిలీపట్నం',
    lat: 16.1875,
    lng: 81.1389,
    sampleLocalities: [
      { nameEn: 'Machilipatnam', nameTe: 'మచిలీపట్నం', lat: 16.1875, lng: 81.1389 },
      { nameEn: 'Gudivada', nameTe: 'గుడివాడ', lat: 16.4352, lng: 80.9926 },
      { nameEn: 'Avanigadda', nameTe: 'అవనిగడ్డ', lat: 16.0209, lng: 80.9163 },
    ],
  },
  {
    id: 'kurnool',
    nameEn: 'Kurnool',
    nameTe: 'కర్నూలు',
    hqEn: 'Kurnool',
    hqTe: 'కర్నూలు',
    lat: 15.8281,
    lng: 78.0373,
    sampleLocalities: [
      { nameEn: 'Kurnool', nameTe: 'కర్నూలు', lat: 15.8281, lng: 78.0373 },
      { nameEn: 'Adoni', nameTe: 'ఆదోని', lat: 15.6279, lng: 77.2750 },
    ],
  },
  {
    id: 'markapuram',
    nameEn: 'Markapuram',
    nameTe: 'మార్కాపురం',
    hqEn: 'Markapuram',
    hqTe: 'మార్కాపురం',
    lat: 15.7351,
    lng: 79.2722,
    sampleLocalities: [
      { nameEn: 'Markapuram', nameTe: 'మార్కాపురం', lat: 15.7351, lng: 79.2722 },
      { nameEn: 'Kanigiri', nameTe: 'కనిగిరి', lat: 15.4080, lng: 79.5123 },
    ],
  },
  {
    id: 'nandyal',
    nameEn: 'Nandyal',
    nameTe: 'నంద్యాల',
    hqEn: 'Nandyal',
    hqTe: 'నంద్యాల',
    lat: 15.4777,
    lng: 78.4836,
    sampleLocalities: [
      { nameEn: 'Nandyal', nameTe: 'నంద్యాల', lat: 15.4777, lng: 78.4836 },
      { nameEn: 'Dhone', nameTe: 'డోన్', lat: 15.3948, lng: 77.8719 },
    ],
  },
  {
    id: 'ntr',
    nameEn: 'NTR',
    nameTe: 'ఎన్టీఆర్',
    hqEn: 'Vijayawada',
    hqTe: 'విజయవాడ',
    lat: 16.5062,
    lng: 80.6480,
    sampleLocalities: [
      { nameEn: 'Vijayawada', nameTe: 'విజయవాడ', lat: 16.5062, lng: 80.6480 },
      { nameEn: 'Nandigama', nameTe: 'నందిగామ', lat: 16.7745, lng: 80.2896 },
    ],
  },
  {
    id: 'palnadu',
    nameEn: 'Palnadu',
    nameTe: 'పల్నాడు',
    hqEn: 'Narasaraopet',
    hqTe: 'నరసరావుపేట',
    lat: 16.2359,
    lng: 80.0490,
    sampleLocalities: [
      { nameEn: 'Narasaraopet', nameTe: 'నరసరావుపేట', lat: 16.2359, lng: 80.0490 },
      { nameEn: 'Sattenapalle', nameTe: 'సత్తెనపల్లి', lat: 16.3962, lng: 80.1517 },
    ],
  },
  {
    id: 'parvathipuram-manyam',
    nameEn: 'Parvathipuram Manyam',
    nameTe: 'పార్వతీపురం మన్యం',
    hqEn: 'Parvathipuram',
    hqTe: 'పార్వతీపురం',
    lat: 18.7810,
    lng: 83.4270,
    sampleLocalities: [
      { nameEn: 'Parvathipuram', nameTe: 'పార్వతీపురం', lat: 18.7810, lng: 83.4270 },
    ],
  },
  {
    id: 'polavaram',
    nameEn: 'Polavaram',
    nameTe: 'పోలవరం',
    hqEn: 'Rampachodavaram',
    hqTe: 'రంపచోడవరం',
    lat: 17.4410,
    lng: 81.7785,
    sampleLocalities: [
      { nameEn: 'Rampachodavaram', nameTe: 'రంపచోడవరం', lat: 17.4410, lng: 81.7785 },
      { nameEn: 'Chinturu', nameTe: 'చింతూరు', lat: 17.7418, lng: 81.3947 },
    ],
  },
  {
    id: 'prakasam',
    nameEn: 'Prakasam',
    nameTe: 'ప్రకాశం',
    hqEn: 'Ongole',
    hqTe: 'ఒంగోలు',
    lat: 15.5057,
    lng: 80.0499,
    sampleLocalities: [
      { nameEn: 'Ongole', nameTe: 'ఒంగోలు', lat: 15.5057, lng: 80.0499 },
      { nameEn: 'Kothapatnam', nameTe: 'కొత్తపట్నం', lat: 15.4426, lng: 80.1304 },
    ],
  },
  {
    id: 'spsr-nellore',
    nameEn: 'SPSR Nellore',
    nameTe: 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు',
    hqEn: 'Nellore',
    hqTe: 'నెల్లూరు',
    lat: 14.4426,
    lng: 79.9865,
    sampleLocalities: [
      { nameEn: 'Nellore', nameTe: 'నెల్లూరు', lat: 14.4426, lng: 79.9865 },
      { nameEn: 'Muthukur', nameTe: 'ముత్తుకూరు', lat: 14.2896, lng: 80.1011 },
      { nameEn: 'Kavali', nameTe: 'కావలి', lat: 14.9132, lng: 79.9930 },
    ],
  },
  {
    id: 'sri-sathya-sai',
    nameEn: 'Sri Sathya Sai',
    nameTe: 'శ్రీ సత్యసాయి',
    hqEn: 'Puttaparthi',
    hqTe: 'పుట్టపర్తి',
    lat: 14.1652,
    lng: 77.8115,
    sampleLocalities: [
      { nameEn: 'Puttaparthi', nameTe: 'పుట్టపర్తి', lat: 14.1652, lng: 77.8115 },
      { nameEn: 'Hindupur', nameTe: 'హిందూపురం', lat: 13.8290, lng: 77.4910 },
    ],
  },
  {
    id: 'srikakulam',
    nameEn: 'Srikakulam',
    nameTe: 'శ్రీకాకుళం',
    hqEn: 'Srikakulam',
    hqTe: 'శ్రీకాకుళం',
    lat: 18.2949,
    lng: 83.8938,
    sampleLocalities: [
      { nameEn: 'Srikakulam', nameTe: 'శ్రీకాకుళం', lat: 18.2949, lng: 83.8938 },
      { nameEn: 'Tekkali', nameTe: 'టెక్కలి', lat: 18.6061, lng: 84.2300 },
    ],
  },
  {
    id: 'tirupati',
    nameEn: 'Tirupati',
    nameTe: 'తిరుపతి',
    hqEn: 'Tirupati',
    hqTe: 'తిరుపతి',
    lat: 13.6288,
    lng: 79.4192,
    sampleLocalities: [
      { nameEn: 'Tirupati', nameTe: 'తిరుపతి', lat: 13.6288, lng: 79.4192 },
      { nameEn: 'Gudur', nameTe: 'గూడూరు', lat: 14.1489, lng: 79.8529 },
      { nameEn: 'Sullurpeta', nameTe: 'సూళ్ళూరుపేట', lat: 13.7029, lng: 80.0252 },
    ],
  },
  {
    id: 'visakhapatnam',
    nameEn: 'Visakhapatnam',
    nameTe: 'విశాఖపట్నం',
    hqEn: 'Visakhapatnam',
    hqTe: 'విశాఖపట్నం',
    lat: 17.6868,
    lng: 83.2185,
    sampleLocalities: [
      { nameEn: 'Visakhapatnam', nameTe: 'విశాఖపట్నం', lat: 17.6868, lng: 83.2185 },
      { nameEn: 'Bheemunipatnam', nameTe: 'భీమునిపట్నం', lat: 17.8897, lng: 83.4526 },
    ],
  },
  {
    id: 'vizianagaram',
    nameEn: 'Vizianagaram',
    nameTe: 'విజయనగరం',
    hqEn: 'Vizianagaram',
    hqTe: 'విజయనగరం',
    lat: 18.1067,
    lng: 83.3956,
    sampleLocalities: [
      { nameEn: 'Vizianagaram', nameTe: 'విజయనగరం', lat: 18.1067, lng: 83.3956 },
      { nameEn: 'Bobbili', nameTe: 'బొబ్బిలి', lat: 18.5735, lng: 83.3563 },
    ],
  },
  {
    id: 'west-godavari',
    nameEn: 'West Godavari',
    nameTe: 'పశ్చిమ గోదావరి',
    hqEn: 'Bhimavaram',
    hqTe: 'భీమవరం',
    lat: 16.5449,
    lng: 81.5212,
    sampleLocalities: [
      { nameEn: 'Bhimavaram', nameTe: 'భీమవరం', lat: 16.5449, lng: 81.5212 },
      { nameEn: 'Palakollu', nameTe: 'పాలకొల్లు', lat: 16.5174, lng: 81.7253 },
      { nameEn: 'Narasapuram', nameTe: 'నరసాపురం', lat: 16.4342, lng: 81.7000 },
      { nameEn: 'Akividu', nameTe: 'ఆకివీడు', lat: 16.5833, lng: 81.3833 },
    ],
  },
  {
    id: 'ysr-kadapa',
    nameEn: 'Y.S.R. Kadapa',
    nameTe: 'వై.ఎస్.ఆర్. కడప',
    hqEn: 'Kadapa',
    hqTe: 'కడప',
    lat: 14.4673,
    lng: 78.8242,
    sampleLocalities: [
      { nameEn: 'Kadapa', nameTe: 'కడప', lat: 14.4673, lng: 78.8242 },
      { nameEn: 'Proddatur', nameTe: 'ప్రొద్దుటూరు', lat: 14.7502, lng: 78.5481 },
    ],
  },
];

export function findNearestAPDistrict(lat: number, lng: number): DistrictInfo {
  let best = AP_DISTRICTS[0];
  let bestDist = Infinity;
  for (const d of AP_DISTRICTS) {
    const dist = (d.lat - lat) ** 2 + (d.lng - lng) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

export function resolveDistrictCoords(districtName: string, localityName?: string): { lat: number; lng: number } | null {
  const dn = districtName.trim().toLowerCase();
  const found = AP_DISTRICTS.find(
    (d) => d.nameEn.toLowerCase() === dn || d.nameTe === districtName.trim() || d.id === dn
  );
  if (!found) return null;
  if (localityName) {
    const ln = localityName.trim().toLowerCase();
    const loc = found.sampleLocalities.find(
      (l) => l.nameEn.toLowerCase() === ln || l.nameTe === localityName.trim()
    );
    if (loc) return { lat: loc.lat, lng: loc.lng };
  }
  return { lat: found.lat, lng: found.lng };
}

// Partial reference list for major aquaculture states (free-text entry always supported for unlisted districts)
export const OTHER_STATE_DISTRICTS: Record<string, string[]> = {
  Telangana: ['Hyderabad', 'Nalgonda', 'Suryapet', 'Khammam', 'Bhadradri Kothagudem', 'Warangal', 'Karimnagar', 'Nizamabad', 'Mahabubnagar', 'Sangareddy'],
  'Tamil Nadu': ['Nagapattinam', 'Mayiladuthurai', 'Ramanathapuram', 'Thoothukudi', 'Thanjavur', 'Chengalpattu', 'Cuddalore', 'Tiruvallur', 'Kanyakumari', 'Tiruvarur'],
  Odisha: ['Balasore', 'Bhadrak', 'Jagatsinghpur', 'Kendrapara', 'Puri', 'Ganjam', 'Khordha', 'Cuttack'],
  'West Bengal': ['Purba Medinipur', 'South 24 Parganas', 'North 24 Parganas', 'Hooghly', 'Howrah', 'Paschim Medinipur', 'Nadia', 'Murshidabad'],
  Gujarat: ['Navsari', 'Valsad', 'Surat', 'Bharuch', 'Bhavnagar', 'Gir Somnath', 'Porbandar', 'Kutch'],
  Maharashtra: ['Palghar', 'Thane', 'Raigad', 'Ratnagiri', 'Sindhudurg', 'Mumbai Suburban', 'Nagpur', 'Nashik'],
  Kerala: ['Alappuzha', 'Ernakulam', 'Thrissur', 'Kollam', 'Kannur', 'Kasaragod', 'Kozhikode', 'Thiruvananthapuram'],
  Karnataka: ['Dakshina Kannada', 'Udupi', 'Uttara Kannada', 'Mysuru', 'Shivamogga', 'Ballari', 'Raichur'],
  Puducherry: ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'],
  Goa: ['North Goa', 'South Goa'],
};


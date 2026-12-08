import { BackupRecord, formatStamp } from '../types/backup';

function offsetStamp(minutesAgo: number): string {
  return formatStamp(new Date(Date.now() - minutesAgo * 60_000));
}

export function createInitialRecords(): BackupRecord[] {
  return [
    // Calls
    {
      id: 'call-101',
      section: 'calls',
      date: offsetStamp(18),
      kind: 'واردة',
      a: '+966 55 248 9104',
      b: 'أحمد المنصور',
      c: '184ث',
    },
    {
      id: 'call-102',
      section: 'calls',
      date: offsetStamp(95),
      kind: 'فائتة',
      a: '+966 50 712 3309',
      b: 'شركة التوصيل السريع',
      c: '0ث',
    },
    {
      id: 'call-103',
      section: 'calls',
      date: offsetStamp(210),
      kind: 'صادرة',
      a: '+966 54 901 6621',
      b: 'خالد العتيبي',
      c: '47ث',
    },
    {
      id: 'call-104',
      section: 'calls',
      date: offsetStamp(1520),
      kind: 'مرفوضة',
      a: '+966 11 490 8820',
      b: '',
      c: '0ث',
    },
    {
      id: 'call-105',
      section: 'calls',
      date: offsetStamp(1690),
      kind: 'واردة',
      a: '+966 56 334 1187',
      b: 'سارة الحربي',
      c: '312ث',
    },

    // SMS
    {
      id: 'sms-201',
      section: 'sms',
      date: offsetStamp(12),
      kind: 'واردة',
      a: 'AlRajhiBank',
      b: 'تم إيداع مبلغ 2,450.00 ر.س في حسابك الجاري رقم **4812.',
      c: '',
    },
    {
      id: 'sms-202',
      section: 'sms',
      date: offsetStamp(74),
      kind: 'مرسلة',
      a: '+966 55 248 9104',
      b: 'وصلت المكتب وسأرسل لك ملف التقرير خلال عشر دقائق.',
      c: '',
    },
    {
      id: 'sms-203',
      section: 'sms',
      date: offsetStamp(1480),
      kind: 'واردة',
      a: 'SPL-Post',
      b: 'شحنتك رقم EE849201SA في طريقها للتسليم اليوم مع المندوب.',
      c: '',
    },
    {
      id: 'sms-204',
      section: 'sms',
      date: offsetStamp(1610),
      kind: 'واردة',
      a: '+966 54 901 6621',
      b: 'لا تنسَ مراجعة نسخة العقد قبل اجتماع الساعة الرابعة.',
      c: '',
    },

    // Contacts
    {
      id: 'contact-301',
      section: 'contacts',
      date: '',
      kind: '',
      a: 'أحمد المنصور',
      b: '+966 55 248 9104',
      c: '',
    },
    {
      id: 'contact-302',
      section: 'contacts',
      date: '',
      kind: '',
      a: 'خالد العتيبي',
      b: '+966 54 901 6621',
      c: '',
    },
    {
      id: 'contact-303',
      section: 'contacts',
      date: '',
      kind: '',
      a: 'سارة الحربي',
      b: '+966 56 334 1187',
      c: '',
    },
    {
      id: 'contact-304',
      section: 'contacts',
      date: '',
      kind: '',
      a: 'شركة التوصيل السريع',
      b: '+966 50 712 3309',
      c: '',
    },
    {
      id: 'contact-305',
      section: 'contacts',
      date: '',
      kind: ' ',
      a: 'مركز الدعم الفني',
      b: '920001844',
      c: '',
    },
  ];
}

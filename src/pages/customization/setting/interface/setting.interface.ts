export interface Setting {
  _id?: string;
  caseOnDelivery?: boolean;
  deliveryInDhaka?: number;
  deliveryOutsideDhaka?: number;
  deliveryOutsideBD?: number;
  deliveryCharges?: any[];
  courierMethods?: any[];
  smsMethods?: any[];
  smsSendingOption?: SmsSendingOption;
  paymentMethods: any[];
  socialLogins: any[];
  chats: any[];
  advancePayment: any[];
  offers: any[];
  analytics: any;
  orderNotification: any;
  productSetting: any;
  currency: any;
  facebookCatalog: any;
  isCashOnDeliveryOff: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface SmsSendingOption {
  orderPlaced?: boolean;
  orderConfirmed?: boolean;
  orderDelivered?: boolean;
  orderCanceled?: boolean;
}

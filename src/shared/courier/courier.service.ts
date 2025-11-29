import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import {
  CourierApiConfig,
  SteadfastCourierPayload,
} from './interfaces/courier.interface';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class CourierService {
  private logger = new Logger(CourierService.name);

  constructor(
    private readonly httpService: HttpService,
    private configService: ConfigService,
  ) {}

  private readonly config = {
    sandbox: {
      baseUrl: 'https://courier-api-sandbox.pathao.com',
      client_id: '7N1aMJQbWm',
      client_secret: 'wRcaibZkUdSNz2EI9ZyuXLlNrnAv0TdPUPXMnD39',
      username: 'test@pathao.com',
      password: 'lovePathao',
      grant_type: 'password',
    },
    live: {
      baseUrl: 'https://api-hermes.pathao.com',
      client_id: '',
      client_secret: '',
      username: '',
      password: '',
      grant_type: 'password',
    },
  };

  // private tokens = {
  //   sandbox: '',
  //   live: '',
  // };

  /**
   * Courier API Methods
   * createOrderWithProvider()
   * getOrderStatusFormCourier()
   */

  public async createOrderWithProvider(
    courierApiConfig: CourierApiConfig,
    payload: SteadfastCourierPayload | any,
  ) {
    const {
      providerName,
      apiKey,
      secretKey,
      username,
      password,
      storeId,
      specialInstruction,
    } = courierApiConfig;

    // console.log("courierApiConfig",courierApiConfig);

    switch (providerName) {
      case 'Steadfast Courier':
        const steadfastApiUrl = 'https://portal.packzy.com/api/v1';
        const response = this.httpService.post(
          `${steadfastApiUrl}/create_order`,
          payload,
          {
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'Api-Key': apiKey,
              'Secret-Key': secretKey,
            },
          },
        );
        const res = await firstValueFrom(response);
        return res.data;

      case 'Pathao Courier':
        const env =
          process.env.PRODUCTION_BUILD === 'true' ? 'live' : 'sandbox';

        if (env === 'live') {
          // const { apiKey, secretKey, username, password } = courierApiConfig;
          this.config.live.client_id = apiKey;
          this.config.live.client_secret = secretKey;
          this.config.live.username = username;
          this.config.live.password = password;
        }

        const rData = await this.createPathaoOrder(
          payload,
          env,
          specialInstruction,
          storeId,
        ); // or 'live'

        return rData;
      default:
        break;
    }
  }

  async createPathaoOrder(
    order: any,
    env: 'sandbox' | 'live' = 'sandbox',
    specialInstruction: any,
    storeId: any,
  ) {
    const token = await this.getAccessToken(env);
    const { baseUrl } = this.config[env];
    const url = `${baseUrl}/aladdin/api/v1/orders`;

    const getFullAddress = () => {
      // return `Division: ${order?.division}, ${order?.shippingAddress}`;
      return `${order?.shippingAddress}`;
    };

    const cashOnDeliveryAmount = () => {
      if (order?.paymentStatus === 'paid') {
        return 0;
      } else {
        return order?.grandTotal ?? 0;
      }
    };
    console.log('env:', env);
    console.log('this.config[env]:', this.config[env]);

    const { city_id, zone_id, area_id } = await this.resolveLocation(
      order,
      token,
      baseUrl,
    );

    const pathaoStoreId = await this.getStoreId(env);
    const finalStoreId = typeof storeId === 'number' ? storeId : pathaoStoreId;

    const payload = {
      store_id: finalStoreId, // required
      merchant_order_id: order.orderId,
      recipient_name: order.name,
      recipient_phone: order.phoneNo,
      recipient_address: getFullAddress(),
      // recipient_city: city_id,
      // recipient_zone: zone_id,
      // recipient_area: area_id,
      delivery_type: order.deliveryType === 'express' ? 12 : 48,
      item_type: 2,
      item_quantity: order.orderedItems.reduce(
        (sum, item) => sum + item.quantity,
        0,
      ),
      item_weight: 1,
      item_description:
        order.orderedItems
          ?.map((item, index) => `Product ${index + 1}: ${item.name}`)
          .join(', ') || 'Product',
      special_instruction: specialInstruction || '',
      amount_to_collect: cashOnDeliveryAmount(),
    };

    try {
      const res = await firstValueFrom(
        this.httpService.post(url, payload, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }),
      );

      return res.data;
    } catch (error) {
      const resData = error?.response?.data;
      const errMessage =
        resData?.message || error?.message || 'Unknown error occurred';
      const errDetails = resData?.errors || null;

      console.error(`[${env}] Order create error`, {
        message: errMessage,
        details: errDetails,
      });

      // Return custom error to caller instead of throwing raw error
      return {
        success: false,
        message: errMessage,
        details: errDetails,
      };
    }
  }

  async getAccessToken(env: 'sandbox' | 'live'): Promise<string> {


    const { baseUrl, ...creds } = this.config[env];
    const url = `${baseUrl}/aladdin/api/v1/issue-token`;

    const response = await firstValueFrom(
      this.httpService.post(
        url,
        {
          ...creds,
          grant_type: 'password',
        },
        {
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    // this.tokens[env] = response.data.access_token;

    return response.data.access_token;
  }

  async getStoreId(env: 'sandbox' | 'live'): Promise<number> {
    const accessToken = await this.getAccessToken(env);
    const baseUrl = this.config[env].baseUrl;
    const url = `${baseUrl}/aladdin/api/v1/stores`;

    const response = await firstValueFrom(
      this.httpService.get(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }),
    );

    const stores = response.data?.data?.data || [];
    if (!stores.length) {
      throw new Error(`[${env}] No stores found for this account.`);
    }

    const defaultStore = stores.find((s) => s.is_default_store) || stores[0];
    return defaultStore.store_id;
  }

  async resolveLocation(order: any, accessToken: string, baseUrl: string) {
    const city_id = await this.resolveCityId(
      order.division,
      accessToken,
      baseUrl,
    );

    let zone_id = order.zone_id;
    // if (!zone_id) {
    //   const zones = await this.getZonesByCity(city_id, accessToken, baseUrl);
    //   zone_id = zones?.[0]?.zone_id || 1;
    //
    //   console.log("shippingAddress ", order.shippingAddress);
    //   console.log("zones", zones);
    // }
    if (!zone_id) {


      const zones = await this.getZonesByCity(city_id, accessToken, baseUrl);


      const shippingAddress = (order.shippingAddress || '').toLowerCase();

      // 1. Exact match
      let matchedZone = null;
      for (const z of zones) {
        if (shippingAddress.includes(z.zone_name.toLowerCase())) {
          matchedZone = z;
          break;
        }
      }

      // 2. Close match
      if (!matchedZone) {
        for (const z of zones) {
          const pattern = z.zone_name.toLowerCase().replace(/[-_\s]/g, '');
          const addrClean = shippingAddress.replace(/[^a-z0-9]/g, '');
          if (addrClean.includes(pattern)) {
            matchedZone = z;
            break;
          }
        }
      }


      zone_id = matchedZone?.zone_id || zones?.[0]?.zone_id || 1;
    }

    let area_id = order.area_id;
    if (!area_id) {
      // Example: shippingAddress already defined
      const shippingAddress = (order.shippingAddress || '').toLowerCase();

      // Call API to get areas by zone_id
      const areas = await this.getAreasByZone(zone_id, accessToken, baseUrl);

      // 1️⃣ Exact match
      let matchedArea = null;

      for (const a of areas) {
        if (shippingAddress.includes(a.area_name.toLowerCase())) {
          matchedArea = a;
          break;
        }
      }

      // 2️⃣ Close match
      if (!matchedArea) {
        for (const a of areas) {
          const pattern = a.area_name.toLowerCase().replace(/[-_\s]/g, '');
          const addrClean = shippingAddress.replace(/[^a-z0-9]/g, '');
          if (addrClean.includes(pattern)) {
            matchedArea = a;
            break;
          }
        }
      }

      // 3️⃣ Fallback
      area_id = matchedArea?.area_id || areas?.[0]?.area_id || 1;



    }

    return { city_id, zone_id, area_id };
  }

  async resolveCityId(
    division: string,
    accessToken: string,
    baseUrl: string,
  ): Promise<number> {
    const fallbackCityId = 1;
    if (!division) return fallbackCityId;

    const formattedDivision = division.trim().toLowerCase();
    const url = `${baseUrl}/aladdin/api/v1/city-list`;

    try {
      const res = await firstValueFrom(
        this.httpService.get(url, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      );

      const cities = res.data?.data?.data || [];
      const match = cities.find((c) =>
        c.city_name.toLowerCase().includes(formattedDivision),
      );
      return match?.city_id || fallbackCityId;
    } catch (err) {
      console.error('City fetch error:', err.response?.data || err.message);
      return fallbackCityId;
    }
  }

  async getZonesByCity(city_id: number, accessToken: string, baseUrl: string) {
    const url = `${baseUrl}/aladdin/api/v1/cities/${city_id}/zone-list`;

    try {
      const res = await firstValueFrom(
        this.httpService.get(url, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      );
      return res.data?.data?.data || [];
    } catch (err) {
      console.error('Zone fetch error:', err.response?.data || err.message);
      return [];
    }
  }

  async getAreasByZone(zone_id: number, accessToken: string, baseUrl: string) {
    const url = `${baseUrl}/aladdin/api/v1/zones/${zone_id}/area-list`;

    try {
      const res = await firstValueFrom(
        this.httpService.get(url, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      );
      return res.data?.data?.data || [];
    } catch (err) {
      console.error('Area fetch error:', err.response?.data || err.message);
      return [];
    }
  }

  public async getOrderStatusFormCourier(
    courierApiConfig: any,
    consignmentId: any,
  ) {
    const { providerName, apiKey, secretKey, username, password } =
      courierApiConfig;

    switch (providerName) {
      case 'Steadfast Courier':
        const steadfastApiUrl = 'https://portal.packzy.com/api/v1';
        const response = this.httpService.get(
          `${steadfastApiUrl}/status_by_cid/${consignmentId}`,
          {
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'Api-Key': apiKey,
              'Secret-Key': secretKey,
            },
          },
        );
        const res = await firstValueFrom(response);
        // const mData = {
        //   ...res.data,
        //   ...{
        //     delivery_status: 'delivered',
        //   },
        // };
        // return mData;
        // console.log('res.data',res.data);
        return res.data;
      case 'Pathao Courier':
        const env =
          process.env.PRODUCTION_BUILD === 'true' ? 'live' : 'sandbox';

        if (env === 'live') {
          this.config.live.client_id = apiKey;
          this.config.live.client_secret = secretKey;
          this.config.live.username = username;
          this.config.live.password = password;
        }

        const orderInfo = await this.getOrderShortInfo(consignmentId, env);
        // console.log('orderInfo', orderInfo);
        return orderInfo;
      default:
        break;
    }
  }

  async getOrderShortInfo(
    consignmentId: string,
    env: 'sandbox' | 'live',
  ): Promise<any | null> {
    const accessToken = await this.getAccessToken(env);
    const baseUrl = this.config[env].baseUrl;
    const url = `${baseUrl}/aladdin/api/v1/orders/${consignmentId}/info`;

    try {
      const response = await firstValueFrom(
        this.httpService.get(url, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        }),
      );

      if (response?.data?.code !== 200) {
        console.warn(
          `[${env}] Unexpected response code for consignment ${consignmentId}`,
          response?.data,
        );
        return null;
      }

      return response.data;
    } catch (error) {
      const errRes = error?.response?.data;

      if (
        error?.response?.status === 404 &&
        errRes?.message === 'Invalid order id'
      ) {
        console.warn(`[${env}] Consignment ID not found: ${consignmentId}`);
        return null; // Don't throw, handle gracefully
      }

      console.error(
        `[${env}] Failed to fetch order info for consignment ${consignmentId}`,
        errRes || error.message,
      );
      throw new Error('Pathao order short info fetch failed.');
    }
  }

  public async checkFraudOrder(phoneNo: string) {
    const url = 'https://bdcourier.com/api/courier-check';

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          url,
          {},
          {
            headers: {
              Authorization:
                'Bearer ' +
                'aRUj4qcT84gyCH4nIqbB2RTMD6jfqQa8n1DytJbe1VKAUE7NnWQP3UHiI6ZF',
            },
            params: { phone: phoneNo },
          },
        ),
      );

      return response.data;
    } catch (error) {
      this.logger.error('Failed to call api', error.response?.data);
      throw error;
    }
  }
}

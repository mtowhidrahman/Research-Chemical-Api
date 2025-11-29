import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AddRmrDto,
  FilterAndPaginationRmrDto,
  GetRmrByIdsDto,
  UpdateRmrDto,
} from './dto/rmr.dto';
import { Rmr } from './interfaces/rmr.interface';
import { Vendor } from 'src/pages/vendor/interfaces/vendor.interface';
import { UtilsService } from 'src/shared/utils/utils.service';
import { ResponsePayload } from 'src/interfaces/response-payload.interface';
import { Shop } from 'src/pages/shop/interfaces/shop.interface';
import * as schedule from 'node-schedule';
import {
  MAX_PRODUCT_UPLOAD,
  MAX_TAGS_UPLOAD,
} from '../../../config/global-variables';
import { Product } from '../../product/interfaces/product.interface';

const ObjectId = Types.ObjectId;

@Injectable()
export class RmrService {
  private logger = new Logger(RmrService.name);

  constructor(
    @InjectModel('Rmr') private readonly rmrModel: Model<Rmr>,
    @InjectModel('Shop') private readonly shopModel: Model<Shop>,
    @InjectModel('Product') private readonly productModel: Model<Product>,
    private utilsService: UtilsService,
  ) {
    this.checkExpireEveryday();
  }

  /**
   * addRmr()
   * getAllRmrByShop()
   * getRmrById()
   * getAllRmrs()
   * getRmrBySlug()
   * getRmrByIds()
   * updateRmrById()
   * updateMultipleRmrById()
   * updateMultipleVendorRmrById()
   * deleteMultipleTrashRmr()
   * deleteMultipleRmrByIdByVendor()
   * deleteMultipleRmrById()
   */
  async addRmr(
    vendor: Vendor,
    shop: string,
    addRmrDto: AddRmrDto,
  ): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      const totalRmrs = await this.rmrModel.countDocuments({
        shop: shop,
      });

      if (totalRmrs && totalRmrs > MAX_TAGS_UPLOAD) {
        return {
          success: false,
          message: 'Sorry! exists your rmr upload limit with this shop.',
        } as ResponsePayload;
      }

      const finalData = {
        ...addRmrDto,
        ...{
          shop: shop,
        },
      };

      const saveData = await this.rmrModel.create(finalData);
      const data = {
        _id: saveData._id,
      };

      return {
        success: true,
        message: 'Success! Rmr added successfully.',
        data,
      } as ResponsePayload;
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  async getAllRmrForUi(shop: string): Promise<ResponsePayload> {
    try {
      const data = await this.rmrModel
        .find({ shop: shop, status: 'publish', isShow: true })
        .select('name startDate images')
        .sort({ priority: -1 });

      return {
        success: true,
        message: 'Success! Data fetch successfully.',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async getAllRmrByShop(
    shop: string,
    filterRmrDto: FilterAndPaginationRmrDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    try {
      if (!shop) {
        return {
          success: false,
          message: 'Sorry! no data found.',
        } as ResponsePayload;
      }

      // Modify Filter
      const { filter } = filterRmrDto;
      filterRmrDto.filter = { ...filter, ...{ shop: shop } };

      return this.getAllRmrs(filterRmrDto, searchQuery);
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  async getRmrById(
    vendor: Vendor,
    shop: string,
    id: string,
    select: string,
  ): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      const data = await this.rmrModel
        .findOne({ _id: id, shop: shop })
        .select(select);

      return {
        success: true,
        message: 'Success! Data fetch successfully.',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async getAllRmrs(
    filterRmrDto: FilterAndPaginationRmrDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    const { filter } = filterRmrDto;
    const { pagination } = filterRmrDto;
    const { sort } = filterRmrDto;
    const { select } = filterRmrDto;
    const { filterGroup } = filterRmrDto;

    // Aggregate Srmres
    const aggregateSrmres = [];
    const aggregateRmrGroupSrmres = [];
    const aggregateBrandGroupSrmres = [];
    const aggregateSubRmrGroupSrmres = [];

    // Essential Variables
    let mFilter = {};
    let mSort = {};
    let mSelect = {};
    let mPagination = {};

    // Match
    if (filter) {
      if (filter['rmr._id']) {
        filter['rmr._id'] = new ObjectId(filter['rmr._id']);
      }

      if (filter['subRmr._id']) {
        filter['subRmr._id'] = new ObjectId(filter['subRmr._id']);
      }

      if (filter['brand._id']) {
        filter['brand._id'] = new ObjectId(filter['brand._id']);
      }

      if (filter['rmrs']) {
        filter['rmrs'] = new ObjectId(filter['rmrs']);
      }

      if (filter['shop']) {
        filter['shop'] = new ObjectId(filter['shop']);
      }
      mFilter = { ...mFilter, ...filter };
    }
    if (searchQuery) {
      // const mSearchQuery = searchQuery.replace(/[^a-zA-Z0-9 ]/g, '');

      mFilter = {
        $and: [
          mFilter,
          {
            $or: [
              { name: this.utilsService.createRegexFromString(searchQuery) },
              // { name: { $regex: mSearchQuery, $options: 'i' } },
            ],
          },
        ],
      };
    }
    // Sort
    if (sort) {
      mSort = sort;
    } else {
      mSort = { createdAt: -1 };
    }

    // Select
    if (select) {
      mSelect = { ...select };
    } else {
      mSelect = { name: 1 };
    }

    // GROUPING FOR FILTER PRODUCTS
    let groupRmr: any;
    let groupBrand: any;
    let groupSubRmr: any;

    if (filterGroup && filterGroup.isGroup) {
      if (filterGroup.rmr) {
        groupRmr = {
          $group: {
            _id: { rmr: '$rmr._id' },
            name: { $first: '$rmr.name' },
            slug: { $first: '$rmr.slug' },
            total: { $sum: 1 },
          },
        };
      }

      if (filterGroup.brand) {
        groupBrand = {
          $group: {
            _id: { brand: '$brand._id' },
            name: { $first: '$brand.name' },
            slug: { $first: '$brand.slug' },
            total: { $sum: 1 },
          },
        };
      }

      if (filterGroup.subRmr) {
        groupSubRmr = {
          $group: {
            _id: { subRmr: '$subRmr._id' },
            name: { $first: '$subRmr.name' },
            slug: { $first: '$subRmr.slug' },
            total: { $sum: 1 },
          },
        };
      }
    }

    // Search A-Z
    if (searchQuery) {
      aggregateSrmres.push({
        $addFields: {
          sortBySearch: {
            $indexOfCP: ['$name', searchQuery.toLowerCase()],
          },
        },
      });
    }

    // Finalize
    if (Object.keys(mFilter).length) {
      // Main
      aggregateSrmres.push({ $match: mFilter });

      // Rmr Groups
      if (groupRmr) {
        // aggregateRmrGroupSrmres.push({ $match: mFilter });
        aggregateRmrGroupSrmres.push(groupRmr);
      }

      // Sub Rmr Groups
      if (groupSubRmr) {
        // aggregateSubRmrGroupSrmres.push({ $match: mFilter });
        aggregateSubRmrGroupSrmres.push(groupSubRmr);
      }

      // Brand Groups
      if (groupBrand) {
        // aggregateBrandGroupSrmres.push({ $match: mFilter });
        aggregateBrandGroupSrmres.push(groupBrand);
      }
    } else {
      if (groupRmr) {
        aggregateRmrGroupSrmres.push(groupRmr);
      }
      if (groupSubRmr) {
        aggregateSubRmrGroupSrmres.push(groupSubRmr);
      }
      if (groupBrand) {
        aggregateBrandGroupSrmres.push(groupBrand);
      }
    }

    if (Object.keys(mSort).length) {
      aggregateSrmres.push({ $sort: mSort });
    }

    if (!pagination) {
      aggregateSrmres.push({ $project: mSelect });
    }

    // Pagination
    if (pagination) {
      if (Object.keys(mSelect).length) {
        mPagination = {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              {
                $skip: pagination.pageSize * pagination.currentPage,
              } /* IF PAGE START FROM 0 OR (pagination.currentPage - 1) IF PAGE 1*/,
              { $limit: pagination.pageSize },
              { $project: mSelect },
            ],
          },
        };
      } else {
        mPagination = {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              {
                $skip: pagination.pageSize * pagination.currentPage,
              } /* IF PAGE START FROM 0 OR (pagination.currentPage - 1) IF PAGE 1*/,
              { $limit: pagination.pageSize },
            ],
          },
        };
      }

      aggregateSrmres.push(mPagination);

      aggregateSrmres.push({
        $project: {
          data: 1,
          count: { $arrayElemAt: ['$metadata.total', 0] },
        },
      });
    }

    try {
      // Main
      const dataAggregates = await this.rmrModel.aggregate(aggregateSrmres, {
        allowDiskUse: true,
      });

      // GROUP FILTER PRODUCTS DATA
      let rmrAggregates: any;
      let subRmrAggregates: any;
      let brandAggregates: any;
      // Rmr
      if (filterGroup && filterGroup.isGroup && filterGroup.rmr) {
        rmrAggregates = await this.rmrModel.aggregate(aggregateRmrGroupSrmres, {
          allowDiskUse: true,
        });
      }

      // Sub Rmr
      if (filterGroup && filterGroup.isGroup && filterGroup.subRmr) {
        subRmrAggregates = await this.rmrModel.aggregate(
          aggregateSubRmrGroupSrmres,
          { allowDiskUse: true },
        );
      }

      // Brand
      if (filterGroup && filterGroup.isGroup && filterGroup.brand) {
        brandAggregates = await this.rmrModel.aggregate(
          aggregateBrandGroupSrmres,
          { allowDiskUse: true },
        );
      }

      // Main Filter Data
      let allFilterGroups: any;
      if (filterGroup && filterGroup.isGroup) {
        allFilterGroups = {
          categories:
            rmrAggregates && rmrAggregates.length ? rmrAggregates : [],
          subCategories:
            subRmrAggregates && subRmrAggregates.length ? subRmrAggregates : [],
          brands:
            brandAggregates && brandAggregates.length ? brandAggregates : [],
        };
      } else {
        allFilterGroups = null;
      }

      if (pagination) {
        if (
          pagination.currentPage < 1 &&
          filter == null &&
          JSON.stringify(sort) == JSON.stringify({ createdAt: -1 })
        ) {
        }

        return {
          ...{ ...dataAggregates[0] },
          ...{
            success: true,
            message: 'Success',
            filterGroup: allFilterGroups,
          },
        } as ResponsePayload;
      } else {
        return {
          data: dataAggregates,
          success: true,
          message: 'Success',
          count: dataAggregates.length,
          filterGroup: allFilterGroups,
        } as ResponsePayload;
      }
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException();
    }
  }

  async getRmrBySlug(
    shop: string,
    slug: string,
    select: string,
  ): Promise<ResponsePayload> {
    try {
      const data = await this.rmrModel
        .findOne({ slug: slug, shop: shop })
        .select(select);

      // Increment view count
      if (data) {
        await this.rmrModel.findByIdAndUpdate(data._id, {
          $inc: {
            totalView: 1,
          },
        });
      }

      return {
        success: true,
        message: 'Success! data fetch successfully.',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async getRmrByIds(
    shop: string,
    getRmrByIdsDto: GetRmrByIdsDto,
    select: string,
  ): Promise<ResponsePayload> {
    try {
      const mIds = getRmrByIdsDto.ids.map((m) => new ObjectId(m));
      const data = await this.rmrModel
        .find({ _id: mIds, shop: shop })
        .select(select);

      return {
        success: true,
        message: 'Success',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * updateRmrById
   * updateMultipleRmrById
   */
  async updateRmrById(
    vendor: Vendor,
    shop: string,
    id: string,
    updateRmrDto: UpdateRmrDto,
  ): Promise<ResponsePayload> {
    try {
      const { name } = updateRmrDto;

      // Check vendor access to shop
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! You do not have access to this shop.',
        };
      }

      // Check if rmr exists
      const fData = await this.rmrModel.findOne({ _id: id, shop: shop });

      if (!fData) {
        return {
          success: false,
          message: 'Rmr not found!',
        };
      }

      const isNameChanged = fData.name.trim() !== name.trim();

      // Update the rmr
      await this.rmrModel.findByIdAndUpdate(id, {
        $set: updateRmrDto,
      });

      // If name changed, update rmr name inside all product documents
      if (isNameChanged) {
        await this.productModel.updateMany(
          {
            'rmrs._id': fData._id,
            shop: shop,
          },
          {
            $set: {
              'rmrs.$.name': name, // only the matched rmr in array will be updated
            },
          },
        );
      }

      return {
        success: true,
        message: 'Success! Rmr updated successfully.',
      };
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException();
    }
  }

  // async updateRmrById(
  //   vendor: Vendor,
  //   shop: string,
  //   id: string,
  //   updateRmrDto: UpdateRmrDto,
  // ): Promise<ResponsePayload> {
  //   try {
  //     // const { name } = updateRmrDto;
  //
  //     const fShop = await this.shopModel.exists({
  //       _id: shop,
  //       'users._id': vendor._id,
  //     });
  //
  //     if (!fShop) {
  //       return {
  //         success: false,
  //         message: 'Sorry! you have no access in this shop',
  //       } as ResponsePayload;
  //     }
  //
  //     let finalSlug: string;
  //     const fData = await this.rmrModel.findOne({ _id: id, shop: shop });
  //
  //     // Check Slug
  //     // if (fData?.name.trim() !== name.trim()) {
  //     //   const newSlug = this.utilsService.transformToSlug(name);
  //
  //     //   const isExists = await this.rmrModel.exists({ slug: newSlug });
  //     //   if (isExists) {
  //     //     finalSlug = this.utilsService.transformToSlug(name, true);
  //     //   } else {
  //     //     finalSlug = newSlug;
  //     //   }
  //     // } else {
  //     //   finalSlug = fData.slug;
  //     // }
  //
  //     const finalData = {
  //       ...updateRmrDto,
  //     };
  //
  //     await this.rmrModel.findByIdAndUpdate(id, {
  //       $set: finalData,
  //     });
  //
  //     return {
  //       success: true,
  //       message: 'Success! data updated successfully.',
  //     } as ResponsePayload;
  //   } catch (err) {
  //     console.log(err);
  //     throw new InternalServerErrorException();
  //   }
  // }

  async updateMultipleRmrById(
    vendor: Vendor,
    shop: string,
    ids: string[],
    updateRmrDto: UpdateRmrDto,
  ): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      if (ids && ids.length) {
        const mIds = ids.map((m) => new ObjectId(m));

        // Delete No Multiple Action Data
        // if (updateRmrDto.slug) {
        //   delete updateRmrDto.slug;
        // }
        await this.rmrModel.updateMany(
          { _id: { $in: mIds } },
          { $set: updateRmrDto },
        );

        return {
          success: true,
          message: 'Success! multiple data updated successfully',
        } as ResponsePayload;
      } else {
        return {
          success: true,
          message: 'Sorry! no id found',
        } as ResponsePayload;
      }
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleTrashRmr(
    vendor: Vendor,
    shop: string,
    ids: string[],
  ): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      await this.rmrModel.deleteMany({ _id: ids, status: 'trash' });
      return {
        success: true,
        message: 'Success! Rmr permanently deleted successfully.',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleRmrByIdByVendor(
    vendor: Vendor,
    shop: string,
    ids: string[],
  ): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
        'users._id': vendor._id,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      // await this.rmrModel.updateMany(
      //   { _id: ids },
      //   {
      //     $set: {
      //       status: 'trash',
      //       deleteDateString: this.utilsService.getDateString(new Date()),
      //     },
      //   },
      // );

      await this.rmrModel.deleteMany({ _id: ids });

      return {
        success: true,
        message: 'Success! Rmr deleted successfully.',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleRmrById(ids: string[]): Promise<ResponsePayload> {
    try {
      await this.rmrModel.deleteMany({ _id: ids });
      return {
        success: true,
        message: 'Success',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteAllTrashByShop(shop: string): Promise<ResponsePayload> {
    try {
      const fShop = await this.shopModel.exists({
        _id: shop,
      });

      if (!fShop) {
        return {
          success: false,
          message: 'Sorry! you have no access in this shop',
        } as ResponsePayload;
      }

      await this.rmrModel.deleteMany({ shop: shop, status: 'trash' });
      return {
        success: true,
        message: 'Success! order permanently deleted successfully.',
      } as ResponsePayload;
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  private async checkExpireEveryday() {
    schedule.scheduleJob('30 3 * * *', async () => {
      await this.checkExpireFromDb();
    });
  }

  private async checkExpireFromDb() {
    try {
      // Calculate the date 10 days ago
      const tenDaysAgo = new Date();
      tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);
      // console.log(tenDaysAgo.toISOString().split('T')[0]);
      // Perform deletion of orders with status 'trash' and deleteDateString <= 10 days ago
      await this.rmrModel.deleteMany({
        status: 'trash',
        deleteDateString: {
          $lte: tenDaysAgo.toISOString().split('T')[0], // Compare as ISO string for date format matching
        },
      });

      // console.log('Auto-deletion task executed successfully.');
    } catch (err) {
      console.error('Error during auto-deletion:', err);
    }
  }
}

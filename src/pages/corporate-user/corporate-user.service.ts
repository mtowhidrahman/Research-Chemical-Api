import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AddCorporateUserDto,
  FilterAndPaginationCorporateUserDto,
  GetCorporateUserByIdsDto,
  UpdateCorporateUserDto,
} from './dto/corporate-user.dto';
import { CorporateUser } from './interfaces/corporate-user.interface';
import { Vendor } from 'src/pages/vendor/interfaces/vendor.interface';
import { UtilsService } from 'src/shared/utils/utils.service';
import { ResponsePayload } from 'src/interfaces/response-payload.interface';
import { Shop } from 'src/pages/shop/interfaces/shop.interface';

import * as schedule from 'node-schedule';
import { Product } from '../product/interfaces/product.interface';
import { MAX_BRAND_UPLOAD } from '../../config/global-variables';

const ObjectId = Types.ObjectId;

@Injectable()
export class CorporateUserService {
  private logger = new Logger(CorporateUserService.name);

  constructor(
    @InjectModel('CorporateUser')
    private readonly corporateUserModel: Model<CorporateUser>,
    @InjectModel('Shop') private readonly shopModel: Model<Shop>,
    @InjectModel('Product') private readonly productModel: Model<Product>,
    private utilsService: UtilsService,
  ) {
    this.checkExpireEveryday();
  }

  /**
   * addCorporateUser()
   * getAllCorporateUserByShop()
   * getCorporateUserById()
   * getAllCorporateUsers()
   * getCorporateUserBySlug()
   * getCorporateUserByIds()
   * updateCorporateUserById()
   * updateMultipleCorporateUserById()
   * updateMultipleVendorCorporateUserById()
   * deleteMultipleTrashCorporateUser()
   * deleteMultipleCorporateUserByIdByVendor()
   * deleteMultipleCorporateUserById()
   */
  async addCorporateUser(
    vendor: Vendor,
    shop: string,
    addCorporateUserDto: AddCorporateUserDto,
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

      const totalCorporateUsers = await this.corporateUserModel.countDocuments({
        shop: shop,
      });

      if (totalCorporateUsers && totalCorporateUsers > MAX_BRAND_UPLOAD) {
        return {
          success: false,
          message:
            'Sorry! exists your corporateUsers upload limit with this shop.',
        } as ResponsePayload;
      }

      const finalData = {
        ...addCorporateUserDto,
        ...{
          shop: shop,
          slug: this.utilsService.transformToSlug(addCorporateUserDto.name),
        },
      };

      const saveData = await this.corporateUserModel.create(finalData);
      const data = {
        _id: saveData._id,
      };

      return {
        success: true,
        message: 'Success! CorporateUser added successfully.',
        data,
      } as ResponsePayload;
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  async getAllCorporateUserForUi(shop: string): Promise<ResponsePayload> {
    try {
      const data = await this.corporateUserModel
        .find({ shop: shop, status: 'publish' })
        .select('name slug images')
        .sort({ createdAt: -1 });

      return {
        success: true,
        message: 'Success! Data fetch successfully.',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async getAllCorporateUserByShop(
    shop: string,
    filterCorporateUserDto: FilterAndPaginationCorporateUserDto,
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
      const { filter } = filterCorporateUserDto;
      filterCorporateUserDto.filter = { ...filter, ...{ shop: shop } };

      return this.getAllCorporateUsers(filterCorporateUserDto, searchQuery);
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  async getCorporateUserById(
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

      const data = await this.corporateUserModel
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

  async getAllCorporateUsers(
    filterCorporateUserDto: FilterAndPaginationCorporateUserDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    const { filter } = filterCorporateUserDto;
    const { pagination } = filterCorporateUserDto;
    const { sort } = filterCorporateUserDto;
    const { select } = filterCorporateUserDto;
    const { filterGroup } = filterCorporateUserDto;

    // Aggregate Stages
    const aggregateStages = [];
    const aggregateCorporateUserGroupStages = [];
    const aggregateSubCorporateUserGroupStages = [];

    // Essential Variables
    let mFilter = {};
    let mSort = {};
    let mSelect = {};
    let mPagination = {};

    // Match
    if (filter) {
      if (filter['corporateUser._id']) {
        filter['corporateUser._id'] = new ObjectId(filter['corporateUser._id']);
      }

      if (filter['subCorporateUser._id']) {
        filter['subCorporateUser._id'] = new ObjectId(
          filter['subCorporateUser._id'],
        );
      }

      if (filter['corporateUser._id']) {
        filter['corporateUser._id'] = new ObjectId(filter['corporateUser._id']);
      }

      if (filter['tags']) {
        filter['tags'] = new ObjectId(filter['tags']);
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
    let groupCorporateUser: any;
    let groupSubCorporateUser: any;

    if (filterGroup && filterGroup.isGroup) {
      if (filterGroup.corporateUser) {
        groupCorporateUser = {
          $group: {
            _id: { corporateUser: '$corporateUser._id' },
            name: { $first: '$corporateUser.name' },
            slug: { $first: '$corporateUser.slug' },
            total: { $sum: 1 },
          },
        };
      }

      if (filterGroup.corporateUser) {
        groupCorporateUser = {
          $group: {
            _id: { corporateUser: '$corporateUser._id' },
            name: { $first: '$corporateUser.name' },
            slug: { $first: '$corporateUser.slug' },
            total: { $sum: 1 },
          },
        };
      }

      if (filterGroup.subCorporateUser) {
        groupSubCorporateUser = {
          $group: {
            _id: { subCorporateUser: '$subCorporateUser._id' },
            name: { $first: '$subCorporateUser.name' },
            slug: { $first: '$subCorporateUser.slug' },
            total: { $sum: 1 },
          },
        };
      }
    }

    // Search A-Z
    if (searchQuery) {
      aggregateStages.push({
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
      aggregateStages.push({ $match: mFilter });

      // CorporateUser Groups
      if (groupCorporateUser) {
        // aggregateCorporateUserGroupStages.push({ $match: mFilter });
        aggregateCorporateUserGroupStages.push(groupCorporateUser);
      }

      // Sub CorporateUser Groups
      if (groupSubCorporateUser) {
        // aggregateSubCorporateUserGroupStages.push({ $match: mFilter });
        aggregateSubCorporateUserGroupStages.push(groupSubCorporateUser);
      }

      // CorporateUser Groups
      if (groupCorporateUser) {
        // aggregateCorporateUserGroupStages.push({ $match: mFilter });
        aggregateCorporateUserGroupStages.push(groupCorporateUser);
      }
    } else {
      if (groupCorporateUser) {
        aggregateCorporateUserGroupStages.push(groupCorporateUser);
      }
      if (groupSubCorporateUser) {
        aggregateSubCorporateUserGroupStages.push(groupSubCorporateUser);
      }
      if (groupCorporateUser) {
        aggregateCorporateUserGroupStages.push(groupCorporateUser);
      }
    }

    if (Object.keys(mSort).length) {
      aggregateStages.push({ $sort: mSort });
    }

    if (!pagination) {
      aggregateStages.push({ $project: mSelect });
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

      aggregateStages.push(mPagination);

      aggregateStages.push({
        $project: {
          data: 1,
          count: { $arrayElemAt: ['$metadata.total', 0] },
        },
      });
    }

    try {
      // Main
      const dataAggregates = await this.corporateUserModel.aggregate(
        aggregateStages,
        {
          allowDiskUse: true,
        },
      );

      // GROUP FILTER PRODUCTS DATA
      let corporateUserAggregates: any;
      let subCorporateUserAggregates: any;
      // CorporateUser
      if (filterGroup && filterGroup.isGroup && filterGroup.corporateUser) {
        corporateUserAggregates = await this.corporateUserModel.aggregate(
          aggregateCorporateUserGroupStages,
          { allowDiskUse: true },
        );
      }

      // Sub CorporateUser
      if (filterGroup && filterGroup.isGroup && filterGroup.subCorporateUser) {
        subCorporateUserAggregates = await this.corporateUserModel.aggregate(
          aggregateSubCorporateUserGroupStages,
          { allowDiskUse: true },
        );
      }

      // CorporateUser
      if (filterGroup && filterGroup.isGroup && filterGroup.corporateUser) {
        corporateUserAggregates = await this.corporateUserModel.aggregate(
          aggregateCorporateUserGroupStages,
          { allowDiskUse: true },
        );
      }

      // Main Filter Data
      let allFilterGroups: any;
      if (filterGroup && filterGroup.isGroup) {
        allFilterGroups = {
          categories:
            corporateUserAggregates && corporateUserAggregates.length
              ? corporateUserAggregates
              : [],
          subCategories:
            subCorporateUserAggregates && subCorporateUserAggregates.length
              ? subCorporateUserAggregates
              : [],
          corporateUsers:
            corporateUserAggregates && corporateUserAggregates.length
              ? corporateUserAggregates
              : [],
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

  async getCorporateUserBySlug(
    shop: string,
    slug: string,
    select: string,
  ): Promise<ResponsePayload> {
    try {
      const data = await this.corporateUserModel
        .findOne({ slug: slug, shop: shop })
        .select(select);

      // Increment view count
      if (data) {
        await this.corporateUserModel.findByIdAndUpdate(data._id, {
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

  async getCorporateUserByIds(
    shop: string,
    getCorporateUserByIdsDto: GetCorporateUserByIdsDto,
    select: string,
  ): Promise<ResponsePayload> {
    try {
      const mIds = getCorporateUserByIdsDto.ids.map((m) => new ObjectId(m));
      const data = await this.corporateUserModel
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
   * updateCorporateUserById
   * updateMultipleCorporateUserById
   */
  async updateCorporateUserById(
    vendor: Vendor,
    shop: string,
    id: string,
    updateCorporateUserDto: UpdateCorporateUserDto,
  ): Promise<ResponsePayload> {
    try {
      const { name } = updateCorporateUserDto;

      // Check vendor access to the shop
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

      // Check if corporateUser exists
      const fData = await this.corporateUserModel.findOne({
        _id: id,
        shop: shop,
      });

      if (!fData) {
        return {
          success: false,
          message: 'CorporateUser not found!',
        };
      }

      // Check if name changed
      const isNameChanged = fData.name.trim() !== name.trim();

      let finalSlug: string;

      if (isNameChanged) {
        const newSlug = this.utilsService.transformToSlug(name);

        const isExists = await this.corporateUserModel.exists({
          slug: newSlug,
        });
        if (isExists) {
          finalSlug = this.utilsService.transformToSlug(name, true);
        } else {
          finalSlug = newSlug;
        }
      } else {
        finalSlug = fData.slug;
      }

      const finalData = {
        ...updateCorporateUserDto,
        slug: finalSlug,
      };

      // Update corporateUser
      await this.corporateUserModel.findByIdAndUpdate(id, {
        $set: finalData,
      });

      // Update products if name has changed
      if (isNameChanged) {
        await this.productModel.updateMany(
          {
            'corporateUser._id': fData._id,
            shop: shop,
          },
          {
            $set: {
              'corporateUser.name': name,
              'corporateUser.slug': finalSlug,
            },
          },
        );
      }

      return {
        success: true,
        message: 'Success! CorporateUser updated successfully.',
      };
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException();
    }
  }

  async updateMultipleCorporateUserById(
    vendor: Vendor,
    shop: string,
    ids: string[],
    updateCorporateUserDto: UpdateCorporateUserDto,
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
        // if (updateCorporateUserDto.slug) {
        //   delete updateCorporateUserDto.slug;
        // }
        await this.corporateUserModel.updateMany(
          { _id: { $in: mIds } },
          { $set: updateCorporateUserDto },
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

  async deleteMultipleTrashCorporateUser(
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

      await this.corporateUserModel.deleteMany({ _id: ids, status: 'trash' });
      return {
        success: true,
        message: 'Success! CorporateUser permanently deleted successfully.',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleCorporateUserByIdByVendor(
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

      // await this.corporateUserModel.updateMany(
      //   { _id: ids },
      //   {
      //     $set: {
      //       status: 'trash',
      //       deleteDateString: this.utilsService.getDateString(new Date()),
      //     },
      //   },
      // );

      await this.corporateUserModel.deleteMany({ _id: ids });

      return {
        success: true,
        message: 'Success! CorporateUser deleted successfully.',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleCorporateUserById(
    ids: string[],
  ): Promise<ResponsePayload> {
    try {
      await this.corporateUserModel.deleteMany({ _id: ids });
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

      await this.corporateUserModel.deleteMany({ shop: shop, status: 'trash' });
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
      await this.corporateUserModel.deleteMany({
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

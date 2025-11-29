import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { RmrService } from './rmr.service';
import {
  AddRmrDto,
  DeleteRmrDto,
  FilterAndPaginationRmrDto,
  GetRmrByIdsDto,
  UpdateRmrDto,
} from './dto/rmr.dto';
import { ResponsePayload } from 'src/interfaces/response-payload.interface';
import { VendorAuthGuard } from 'src/pages/vendor/guards/vendor-auth.guard';
import { MongoIdValidationPipe } from 'src/pipes/mongo-id-validation.pipe';

@Controller('rmr')
export class RmrController {
  private logger = new Logger(RmrController.name);

  constructor(private rmrService: RmrService) {}

  /**
   * Public Api
   * getAllRmrByShop()
   * getRmrBySlug()
   * getRmrByIds()
   */
  @Get('/get-all-data')
  @UsePipes(ValidationPipe)
  async getAllRmrForUi(
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.rmrService.getAllRmrForUi(shop);
  }

  @Post('/get-all-by-shop')
  @UsePipes(ValidationPipe)
  async getAllRmrByShop(
    @Body() filterRmrDto: FilterAndPaginationRmrDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    return await this.rmrService.getAllRmrByShop(
      shop,
      filterRmrDto,
      searchString,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get-by-slug/:slug')
  async getRmrBySlug(
    @Param('slug') slug: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('select') select: string,
  ): Promise<ResponsePayload> {
    return await this.rmrService.getRmrBySlug(shop, slug, select);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/get-rmrs-by-ids')
  async getRmrByIds(
    @Body() getRmrByIdsDto: GetRmrByIdsDto,
    @Query('select') select: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.rmrService.getRmrByIds(shop, getRmrByIdsDto, select);
  }

  /**
   * Vendor Secure Api
   * addRmr()
   * getRmrById()
   * updateRmrById()
   * updateMultipleRmrById()
   * deleteMultipleRmrByIdByVendor()
   * deleteMultipleTrashRmr()
   */

  @Post('/add')
  @UseGuards(VendorAuthGuard)
  async addRmr(
    @Body()
    addRmrDto: AddRmrDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.addRmr(req.user, shop, addRmrDto);
  }

  @Version(VERSION_NEUTRAL)
  @Get('get-by-id/:id')
  @UseGuards(VendorAuthGuard)
  async getRmrById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('select') select: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.getRmrById(req.user, shop, id, select);
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update/:id')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async updateRmrById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Body() updateRmrDto: UpdateRmrDto,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.updateRmrById(
      req.user,
      shop,
      id,
      updateRmrDto,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-multiple')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async updateMultipleRmrById(
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Body() updateRmrDto: UpdateRmrDto,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.updateMultipleRmrById(
      req.user,
      shop,
      updateRmrDto.ids,
      updateRmrDto,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async deleteMultipleRmrByIdByVendor(
    @Body() deleteRmrDto: DeleteRmrDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.deleteMultipleRmrByIdByVendor(
      req.user,
      shop,
      deleteRmrDto.ids,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple-trash')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async deleteMultipleTrashRmr(
    @Body() deleteRmrDto: DeleteRmrDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.rmrService.deleteMultipleTrashRmr(
      req.user,
      shop,
      deleteRmrDto.ids,
    );
  }

  /**
   * Admin Secure Api
   * getAllRmrs()
   * deleteMultipleRmrById()
   */

  @Version(VERSION_NEUTRAL)
  @Post('/delete-all-trash-by-shop')
  @UsePipes(ValidationPipe)
  // @UseGuards(AffiliateAuthGuard)
  async deleteAllTrashByShop(
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.rmrService.deleteAllTrashByShop(shop);
  }
}

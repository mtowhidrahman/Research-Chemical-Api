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
import { CorporateUserService } from './corporate-user.service';
import {
  AddCorporateUserDto,
  DeleteCorporateUserDto,
  FilterAndPaginationCorporateUserDto,
  GetCorporateUserByIdsDto,
  UpdateCorporateUserDto,
} from './dto/corporate-user.dto';
import { ResponsePayload } from 'src/interfaces/response-payload.interface';
import { VendorAuthGuard } from 'src/pages/vendor/guards/vendor-auth.guard';
import { MongoIdValidationPipe } from 'src/pipes/mongo-id-validation.pipe';

@Controller('corporateUser')
export class CorporateUserController {
  private logger = new Logger(CorporateUserController.name);

  constructor(private corporateUserService: CorporateUserService) {}

  /**
   * Public Api
   * getAllCorporateUserByShop()
   * getCorporateUserBySlug()
   * getCorporateUserByIds()
   */

  @Get('/get-all-data')
  @UsePipes(ValidationPipe)
  async getAllCorporateUserForUi(
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.getAllCorporateUserForUi(shop);
  }

  @Post('/get-all-by-shop')
  @UsePipes(ValidationPipe)
  async getAllCorporateUserByShop(
    @Body() filterCorporateUserDto: FilterAndPaginationCorporateUserDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.getAllCorporateUserByShop(
      shop,
      filterCorporateUserDto,
      searchString,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get-by-slug/:slug')
  async getCorporateUserBySlug(
    @Param('slug') slug: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('select') select: string,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.getCorporateUserBySlug(
      shop,
      slug,
      select,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/get-corporateUsers-by-ids')
  async getCorporateUserByIds(
    @Body() getCorporateUserByIdsDto: GetCorporateUserByIdsDto,
    @Query('select') select: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.getCorporateUserByIds(
      shop,
      getCorporateUserByIdsDto,
      select,
    );
  }

  /**
   * Vendor Secure Api
   * addCorporateUser()
   * getCorporateUserById()
   * updateCorporateUserById()
   * updateMultipleCorporateUserById()
   * deleteMultipleCorporateUserByIdByVendor()
   * deleteMultipleTrashCorporateUser()
   */

  @Post('/add')
  @UseGuards(VendorAuthGuard)
  async addCorporateUser(
    @Body()
    addCorporateUserDto: AddCorporateUserDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.addCorporateUser(
      req.user,
      shop,
      addCorporateUserDto,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('get-by-id/:id')
  @UseGuards(VendorAuthGuard)
  async getCorporateUserById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Query('select') select: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.getCorporateUserById(
      req.user,
      shop,
      id,
      select,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update/:id')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async updateCorporateUserById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Body() updateCorporateUserDto: UpdateCorporateUserDto,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.updateCorporateUserById(
      req.user,
      shop,
      id,
      updateCorporateUserDto,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-multiple')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async updateMultipleCorporateUserById(
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Body() updateCorporateUserDto: UpdateCorporateUserDto,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.updateMultipleCorporateUserById(
      req.user,
      shop,
      updateCorporateUserDto.ids,
      updateCorporateUserDto,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async deleteMultipleCorporateUserByIdByVendor(
    @Body() deleteCorporateUserDto: DeleteCorporateUserDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.deleteMultipleCorporateUserByIdByVendor(
      req.user,
      shop,
      deleteCorporateUserDto.ids,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple-trash')
  @UsePipes(ValidationPipe)
  @UseGuards(VendorAuthGuard)
  async deleteMultipleTrashCorporateUser(
    @Body() deleteCorporateUserDto: DeleteCorporateUserDto,
    @Query('shop', MongoIdValidationPipe) shop: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.deleteMultipleTrashCorporateUser(
      req.user,
      shop,
      deleteCorporateUserDto.ids,
    );
  }

  /**
   * Admin Secure Api
   * getAllCorporateUsers()
   * deleteMultipleCorporateUserById()
   */

  @Version(VERSION_NEUTRAL)
  @Post('/delete-all-trash-by-shop')
  @UsePipes(ValidationPipe)
  // @UseGuards(AffiliateAuthGuard)
  async deleteAllTrashByShop(
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return await this.corporateUserService.deleteAllTrashByShop(shop);
  }
}

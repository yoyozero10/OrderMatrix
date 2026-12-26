import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

@ApiTags('Users')
@ApiBearerAuth('access-token')
@Controller('users/me/addresses')
@UseGuards(JwtAuthGuard)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy sổ địa chỉ giao hàng của người dùng hiện tại' })
  @ApiResponse({ status: 200, description: 'Danh sách địa chỉ giao hàng' })
  async findAll(@Request() req) {
    return this.addressesService.findAllForUser(req.user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Thêm địa chỉ giao hàng mới' })
  @ApiResponse({ status: 201, description: 'Tạo địa chỉ thành công' })
  async create(@Request() req, @Body() dto: CreateAddressDto) {
    return this.addressesService.createForUser(req.user.id, dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật địa chỉ giao hàng' })
  @ApiResponse({ status: 200, description: 'Cập nhật địa chỉ thành công' })
  async update(
    @Request() req,
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressesService.updateForUser(req.user.id, id, dto);
  }

  @Patch(':id/default')
  @ApiOperation({ summary: 'Đặt địa chỉ làm mặc định' })
  @ApiResponse({ status: 200, description: 'Đặt mặc định thành công' })
  async setDefault(@Request() req, @Param('id') id: string) {
    return this.addressesService.setDefaultForUser(req.user.id, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa địa chỉ giao hàng' })
  @ApiResponse({ status: 200, description: 'Xóa địa chỉ thành công' })
  async remove(@Request() req, @Param('id') id: string) {
    return this.addressesService.removeForUser(req.user.id, id);
  }
}

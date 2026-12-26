import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { WishlistService } from './wishlist.service';

@ApiTags('Wishlist')
@ApiBearerAuth('access-token')
@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách sản phẩm yêu thích của tôi' })
  @ApiResponse({ status: 200, description: 'Danh sách sản phẩm yêu thích' })
  async getMyWishlist(@Request() req) {
    return this.wishlistService.getMyWishlist(req.user.id);
  }

  @Get('ids')
  @ApiOperation({ summary: 'Lấy danh sách productId đã thích' })
  async getMyWishlistIds(@Request() req) {
    return this.wishlistService.getMyWishlistIds(req.user.id);
  }

  @Post('toggle/:productId')
  @ApiOperation({ summary: 'Thêm hoặc bỏ sản phẩm khỏi danh sách yêu thích' })
  async toggleWishlist(@Request() req, @Param('productId') productId: string) {
    return this.wishlistService.toggleWishlist(req.user.id, productId);
  }

  @Delete(':productId')
  @ApiOperation({ summary: 'Xóa sản phẩm khỏi danh sách yêu thích' })
  async removeFromWishlist(@Request() req, @Param('productId') productId: string) {
    return this.wishlistService.removeFromWishlist(req.user.id, productId);
  }
}

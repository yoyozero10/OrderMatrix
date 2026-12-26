import {
  Body,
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
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('products/:productId/reviews')
  @ApiOperation({ summary: 'Lấy danh sách đánh giá và điểm sao trung bình của sản phẩm' })
  @ApiResponse({ status: 200, description: 'Danh sách đánh giá' })
  async getProductReviews(@Param('productId') productId: string) {
    return this.reviewsService.getProductReviews(productId);
  }

  @Get('products/:productId/reviews/eligibility')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kiểm tra quyền đánh giá (đã mua hoàn tất đơn hàng chưa)' })
  async getEligibility(@Request() req, @Param('productId') productId: string) {
    return this.reviewsService.getEligibility(req.user.id, productId);
  }

  @Post('products/:productId/reviews')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Tạo hoặc cập nhật đánh giá sản phẩm (yêu cầu Verified Purchase)' })
  @ApiResponse({ status: 201, description: 'Đánh giá thành công' })
  @ApiResponse({ status: 403, description: 'Chưa mua hoàn tất sản phẩm này' })
  async createOrUpdateReview(
    @Request() req,
    @Param('productId') productId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createOrUpdateReview(req.user.id, productId, dto);
  }

  @Delete('reviews/:reviewId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Xóa đánh giá (chủ sở hữu hoặc admin)' })
  async deleteReview(@Request() req, @Param('reviewId') reviewId: string) {
    return this.reviewsService.deleteReview(
      req.user.id,
      reviewId,
      req.user.role === 'admin',
    );
  }
}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { AdminUsersController } from './admin-users.controller';
import { AddressesService } from './addresses.service';
import { AddressesController } from './addresses.controller';
import { User } from './entities/user.entity';
import { Address } from './entities/address.entity';
import { Order } from '../orders/entities/order.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Address, Order])],
  providers: [UsersService, AddressesService],
  controllers: [UsersController, AdminUsersController, AddressesController],
  exports: [UsersService, AddressesService],
})
export class UsersModule {}

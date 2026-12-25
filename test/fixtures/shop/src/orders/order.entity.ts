import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../shared/base.entity';
import { User } from '../users/user.entity';

@Entity('orders')
export class Order extends BaseEntity {
  @Index()
  @Column({ default: 'new' })
  status: string;

  @Column({ type: 'decimal', nullable: true })
  total: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: User;
}

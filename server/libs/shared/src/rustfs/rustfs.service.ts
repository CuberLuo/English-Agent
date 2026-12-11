import { Injectable, OnModuleInit } from '@nestjs/common';
import * as Minio from 'minio'; //minio SDK 是通用 S3 客户端，直接连 RustFS
import { ConfigService } from '@nestjs/config'; //操作环境变量
@Injectable()
export class RustfsService implements OnModuleInit {
  private readonly s3Client: Minio.Client; //S3 客户端（连 RustFS）
  constructor(private readonly configService: ConfigService) {
    this.s3Client = new Minio.Client({
      endPoint: this.configService.get<string>('RUSTFS_ENDPOINT')!, //RustFS地址
      port: Number(this.configService.get('RUSTFS_PORT')), //RustFS端口
      useSSL: !!Number(this.configService.get<string>('RUSTFS_USE_SSL')), //是否使用SSL
      accessKey: this.configService.get<string>('RUSTFS_ACCESS_KEY')!, //访问密钥
      secretKey: this.configService.get<string>('RUSTFS_SECRET_KEY')!, //密钥
    });
  }
  //Nestjs的生命周期 也就是模块初始化时执行
  async onModuleInit() {
    //读取bucket桶名
    const bucket = this.configService.get<string>('RUSTFS_BUCKET')!;
    //判断桶是否存在
    const exists = await this.s3Client.bucketExists(bucket);
    //如果桶不存在，则创建桶
    if (!exists) {
      await this.s3Client.makeBucket(bucket);
      await this.s3Client.setBucketPolicy(
        bucket,
        JSON.stringify({
          Version: '2012-10-17', //策略语言版本版本 类似于http版本 例如http1.1 http2.0 这个值固定即可
          Statement: [
            {
              Sid: 'PublicReadObjects', //给这个规则起一个名字
              Effect: 'Allow', //允许打开这个规则 Allow 允许 Deny 拒绝
              Principal: '*', //所有人
              Action: ['s3:GetObject'], //允许浏览器获取对象
              Resource: [`arn:aws:s3:::${bucket}/*`], //允许读取桶内的所有资源
            },
          ],
        }),
      );
    }
  }
  //获取S3客户端
  getClient() {
    return this.s3Client;
  }
  //获取桶名
  getBucket() {
    return this.configService.get<string>('RUSTFS_BUCKET')!;
  }
}

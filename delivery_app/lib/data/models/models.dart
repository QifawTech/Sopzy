class DeliveryPartnerModel {
  final String id;
  final String userId;
  final String name;
  final String email;
  final String phone;
  final String? profileImage;
  final String? vehicleType;
  final String? vehicleName;
  final String? aadharNumber;
  final String? aadharImage;
  final String? drivingLicenseNumber;
  final String? drivingLicenseImage;
  final bool isActive;
  final bool isApproved;
  final bool isAvailable;
  final String? rejectionReason;
  final String? createdAt;

  DeliveryPartnerModel({
    required this.id, required this.userId, required this.name,
    required this.email, required this.phone, this.profileImage,
    this.vehicleType, this.vehicleName,
    this.aadharNumber, this.aadharImage, this.drivingLicenseNumber,
    this.drivingLicenseImage, required this.isActive, required this.isApproved,
    this.isAvailable = false, this.rejectionReason, this.createdAt,
  });

  factory DeliveryPartnerModel.fromJson(Map<String, dynamic> json) => DeliveryPartnerModel(
    id: json['id']?.toString() ?? '',
    userId: json['user_id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    email: json['email']?.toString() ?? '',
    phone: json['phone']?.toString() ?? '',
    profileImage: json['profile_image'] as String?,
    vehicleType: json['vehicle_type'] as String?,
    vehicleName: json['vehicle_name'] as String?,
    aadharNumber: json['aadhar_number'] as String?,
    aadharImage: json['aadhar_image'] as String?,
    drivingLicenseNumber: json['driving_license_number'] as String?,
    drivingLicenseImage: json['driving_license_image'] as String?,
    isActive: json['is_active'] as bool? ?? false,
    isApproved: json['is_approved'] as bool? ?? false,
    isAvailable: json['is_available'] as bool? ?? false,
    rejectionReason: json['rejection_reason'] as String?,
    createdAt: json['created_at'] as String?,
  );
}

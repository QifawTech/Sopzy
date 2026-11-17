import '../../core/di/api_client.dart';
import '../models/models.dart';

class DeliveryAuthDataSource {
  final ApiClient client;
  DeliveryAuthDataSource(this.client);

  Future<DeliveryPartnerModel> register({
    required String name, required String email, required String phone,
    required String username, required String password,
    String? vehicleType, String? vehicleName, String? profileImage,
    String? aadharNumber, String? aadharImage,
    String? drivingLicenseNumber, String? drivingLicenseImage,
    String? referralCode,
  }) async {
    final data = await client.post('/delivery/register', body: {
      'name': name, 'email': email, 'phone': phone,
      'username': username, 'password': password,
      if (vehicleType != null) 'vehicle_type': vehicleType,
      if (vehicleName != null) 'vehicle_name': vehicleName,
      if (profileImage != null && profileImage.isNotEmpty) 'profile_image': profileImage,
      if (aadharNumber != null) 'aadhar_number': aadharNumber,
      if (aadharImage != null) 'aadhar_image': aadharImage,
      if (drivingLicenseNumber != null) 'driving_license_number': drivingLicenseNumber,
      if (drivingLicenseImage != null) 'driving_license_image': drivingLicenseImage,
      if (referralCode != null && referralCode.trim().isNotEmpty)
        'referral_code': referralCode.trim(),
    });
    return DeliveryPartnerModel.fromJson(data as Map<String, dynamic>);
  }
  Future<void> login({required String username, required String password}) async {
    final data = await client.post('/delivery/login', body: {
      'username': username,
      'password': password,
    });
    await client.setTokens(
      accessToken: data['access_token'] as String?,
      refreshToken: data['refresh_token'] as String?,
    );
  }

  Future<DeliveryPartnerModel> getProfile() async {
    final data = await client.get('/delivery/profile');
    return DeliveryPartnerModel.fromJson(data as Map<String, dynamic>);
  }

  Future<void> updateMyProfile({
    String? name,
    String? phone,
    String? vehicleType,
    String? vehicleName,
    String? profileImage,
  }) async {
    await client.patch('/delivery/me', body: {
      if (name != null) 'name': name,
      if (phone != null) 'phone': phone,
      if (vehicleType != null) 'vehicle_type': vehicleType,
      if (vehicleName != null) 'vehicle_name': vehicleName,
      if (profileImage != null) 'profile_image': profileImage,
    });
  }

  Future<void> logout() => client.setTokens(accessToken: null, refreshToken: null);

  Future<bool> isLoggedIn() async {
    await client.init();
    return client.isAuthenticated;
  }
}

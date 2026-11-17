import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/image_upload.dart';
import '../blocs/auth/auth_bloc.dart';
import '../widgets/auth_widgets.dart';
import 'home_screen.dart';

class RegisterScreen extends StatelessWidget {
  const RegisterScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => sl<AuthBloc>(),
      child: const _RegisterView(),
    );
  }
}

class _RegisterView extends StatefulWidget {
  const _RegisterView();

  @override
  State<_RegisterView> createState() => _RegisterViewState();
}

class _RegisterViewState extends State<_RegisterView> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  String? _profileImageUrl;
  final _picker = ImagePicker();

  Future<void> _pickProfileImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 400,
      maxHeight: 400,
      imageQuality: 70,
    );
    if (image == null) return;
    final bytes = await image.readAsBytes();
    final url = await ImageUploader.uploadImage(bytes, image.name);
    if (url != null && mounted) {
      setState(() => _profileImageUrl = url);
    }
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    context.read<AuthBloc>().add(AuthRegisterRequested(
      name: _nameCtrl.text.trim(),
      email: _emailCtrl.text.trim(),
      phone: _phoneCtrl.text.trim(),
      username: _usernameCtrl.text.trim(),
      password: _passwordCtrl.text,
      profileImage: _profileImageUrl,
    ));
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthAuthenticated) {
          Navigator.of(context).pushAndRemoveUntil(
            MaterialPageRoute(
              builder: (_) =>
                  HomeScreen(initialProfileImage: _profileImageUrl ?? ''),
            ),
            (route) => false,
          );
        }
      },
      builder: (context, state) {
        final isLoading = state is AuthLoading;
        final error = state is AuthError ? state.message : null;
        return AuthShell(
          role: 'CUSTOMER',
          headline: 'Join Sopzy.\nEat happy.',
          tagline: 'Create your account and order from stores around you.',
          title: 'Create account',
          subtitle: 'A few details and you are ready to order.',
          onBack: () => Navigator.of(context).maybePop(),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: GestureDetector(
                    onTap: _pickProfileImage,
                    child: Stack(
                      children: [
                        CircleAvatar(
                          radius: 46,
                          backgroundColor: AppColors.mutedBg,
                          backgroundImage: _profileImageUrl != null
                              ? NetworkImage(_profileImageUrl!)
                              : null,
                          child: _profileImageUrl == null
                              ? const Icon(Icons.person_outline, size: 38, color: AppColors.subtle)
                              : null,
                        ),
                        Positioned(
                          bottom: 0,
                          right: 0,
                          child: Container(
                            padding: const EdgeInsets.all(6),
                            decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
                            child: const Icon(Icons.camera_alt, size: 15, color: Colors.white),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                const Center(
                  child: Text('Tap to add photo', style: TextStyle(color: AppColors.subtle, fontSize: 12)),
                ),
                const SizedBox(height: 20),
                AuthField(
                  controller: _nameCtrl,
                  label: 'Full Name',
                  hint: 'Your full name',
                  icon: Icons.person_outline,
                  capitalization: TextCapitalization.words,
                  validator: (v) => v == null || v.trim().length < 2 ? 'Enter your name' : null,
                ),
                AuthField(
                  controller: _emailCtrl,
                  label: 'Email',
                  hint: 'you@example.com',
                  icon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                  validator: (v) => (v == null || !v.contains('@')) ? 'Enter a valid email' : null,
                ),
                AuthField(
                  controller: _phoneCtrl,
                  label: 'Phone Number',
                  hint: '10-digit mobile number',
                  icon: Icons.phone_outlined,
                  keyboardType: TextInputType.phone,
                  validator: (v) => (v == null || v.trim().length < 10) ? 'Enter a valid phone' : null,
                ),
                AuthField(
                  controller: _usernameCtrl,
                  label: 'Username',
                  hint: 'Choose a username',
                  icon: Icons.alternate_email,
                  validator: (v) => (v == null || v.trim().length < 3) ? 'At least 3 characters' : null,
                ),
                AuthField(
                  controller: _passwordCtrl,
                  label: 'Password',
                  hint: 'At least 6 characters',
                  icon: Icons.lock_outline,
                  password: true,
                  validator: (v) => (v == null || v.length < 6) ? 'At least 6 characters' : null,
                ),
                if (error != null) AuthErrorBanner(error),
                AuthButton(
                  label: 'Create Account',
                  loading: isLoading,
                  onPressed: _submit,
                ),
                const SizedBox(height: 10),
                AuthSwitch(
                  prompt: 'Already have an account?',
                  action: 'Sign in',
                  onTap: () => Navigator.of(context).maybePop(),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

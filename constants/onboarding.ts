export type OnboardingPage = {
  title: string;
  description: string;
  image: number;
  imageLabel: string;
};

export const onboardingPages: OnboardingPage[] = [
  {
    title: 'A better way to shop',
    description: 'Discover trusted essentials and exciting finds, all in one place.',
    image: require('../assets/images/onboarding_img1.png'),
    imageLabel: 'Illustration of a shopper browsing products',
  },
  {
    title: 'Save on every order',
    description: 'Enjoy great value and convenient ways to shop for what you need.',
    image: require('../assets/images/onboarding_img2.png'),
    imageLabel: 'Illustration of a shopper finding a special offer',
  },
  {
    title: 'Everything, made simple',
    description: 'Browse, choose, and get started with BrillPrime today.',
    image: require('../assets/images/onboarding_img3.png'),
    imageLabel: 'Illustration of a shopper exploring an online store',
  },
];

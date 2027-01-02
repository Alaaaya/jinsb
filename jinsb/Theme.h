//  Theme.h - the look of jinsb's own screens: colours, type, icon tiles, glass cards and the animated controls.
//  Presentation only: nothing here knows about injection, tweaks or sources.
#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface JTheme : NSObject
// palette
@property (class, nonatomic, readonly) UIColor *violet;     // #7C3AED
@property (class, nonatomic, readonly) UIColor *pink;       // #FF2D87
@property (class, nonatomic, readonly) UIColor *cyan;       // #00D4FF
@property (class, nonatomic, readonly) UIColor *lime;       // #B6FF3B
@property (class, nonatomic, readonly) UIColor *orange;     // #FF7A00
@property (class, nonatomic, readonly) UIColor *accent;     // violet, lighter in dark mode
@property (class, nonatomic, readonly) UIColor *success;    // a green that reads on light and dark
@property (class, nonatomic, readonly) UIColor *logBackground;      // the log card: dark in both modes
@property (class, nonatomic, readonly) NSArray<UIColor *> *heroColors;     // violet -> pink -> orange
@property (class, nonatomic, readonly) NSArray<UIColor *> *bannerColors;   // cyan -> violet -> pink
@property (class, nonatomic, readonly) BOOL reduceMotion;

+ (UIFont *)rounded:(CGFloat)size weight:(UIFontWeight)weight style:(UIFontTextStyle)style;     // SF Rounded, follows Dynamic Type
+ (UIFont *)roundedFixed:(CGFloat)size weight:(UIFontWeight)weight;                             // SF Rounded at exactly that size
+ (UIColor *)colorForName:(NSString *)name;                  // the same name always gets the same palette colour
+ (NSString *)symbolForTweak:(NSString *)name;               // an SF Symbol that fits a tweak's name
// a Sileo style rounded square with a white symbol on a gradient of that colour
+ (UIImage *)tileWithSymbol:(NSString *)symbol color:(UIColor *)color side:(CGFloat)side;
+ (UIImage *)tileForName:(NSString *)name side:(CGFloat)side;     // tile with the symbol and colour of that tweak

+ (void)applyAppearance;                                     // once, before the first window
+ (UIVisualEffectView *)glassCardWithCornerRadius:(CGFloat)radius;      // Liquid Glass on iOS 26, material blur before
+ (void)roundContinuous:(UIView *)view radius:(CGFloat)radius;
+ (void)softShadow:(UIView *)view;
+ (void)animateAppearanceOfCell:(UITableViewCell *)cell at:(NSIndexPath *)ip inTable:(UITableView *)table;     // first time a row shows
+ (void)showSuccessIn:(nullable UIView *)view;                        // a checkmark that draws itself, then fades
+ (void)tapHaptic;
+ (void)successHaptic;
@end

// A view whose layer is a CAGradientLayer.
@interface JGradientView : UIView
@property (nonatomic, copy) NSArray<UIColor *> *colors;
@property (nonatomic, readonly) CAGradientLayer *gradient;
- (void)startFlowing;        // the colours drift slowly (not with Reduce Motion)
@end

// A word painted with a moving gradient.
@interface JGradientLabel : UIView
@property (nonatomic, readonly) UILabel *label;
@property (nonatomic, copy) NSArray<UIColor *> *colors;
@end

// The big pill button: gradient, shimmer, pulsing glow, haptic and a spring when pressed.
@interface JHeroButton : UIControl
@property (nonatomic, copy) NSString *title;
@property (nonatomic, copy, nullable) NSString *subtitle;
@property (nonatomic, copy) NSString *symbol;
@property (nonatomic, copy) NSArray<UIColor *> *colors;
@property (nonatomic, assign) BOOL busy;             // a spinner and a faster shimmer
@property (nonatomic, assign) BOOL calm;             // no glow pulse (e.g. when the tweaks already run)
@end

NS_ASSUME_NONNULL_END
